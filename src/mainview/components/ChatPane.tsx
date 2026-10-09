import { Dialog } from "radix-ui";
import type { CommandResult } from "../../shared/commands";
import { useCallback, useEffect, useState } from "react";
import { DEFAULT_EFFORT, DEFAULT_MODELS } from "../../shared/config";
import { ArrowRight, Crown, Folder, GitBranch, GitMerge, PanelRight, Terminal } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  ACCESS_LABELS,
  type Access,
  type Bee,
  type Block,
  type ImageUpload,
  type ProviderId,
  type ProviderInfo,
} from "../../shared/bee";
import { useTerminalSessions } from "@/hooks/useTerminalSessions";
import { beeStatus, timeAgo } from "../lib/format";
import { rpc } from "../rpc";
import { ModelPicker } from "./ModelPicker";
import { Honeycomb } from "./Honeycomb";
import { ContextControl } from "./ContextControl";
import { Composer } from "./Composer";
import { PermissionPrompt } from "./PermissionPrompt";
import { Transcript } from "./Transcript";

type Props = {
  active?: boolean;
  bee?: Bee; // undefined for a new session that hasn't started yet
  cwd: string; // the project folder, or ~/.hive for the Queen
  providers: ProviderInfo[];
  canWorktree: boolean; // the project is a git repo with commits
  onCreated: (bee: Bee) => void; // a new session got its first message
  codeOpen?: boolean; // the code pane is showing
  onClose?: () => void;
  onToggleCode?: () => void; // shows the code pane button when set
  defaultModel?: string; // the Claude model a new session starts with
  defaultAccess?: Access; // what a new session may do without asking
};

// One chat: a session with a bee or the Queen, or a new session about to
// start. The first message of a new session creates the bee with the
// provider, model and workspace picked in the composer.
export function ChatPane({
  active = true,
  bee,
  cwd,
  providers,
  canWorktree,
  onCreated,
  codeOpen,
  onToggleCode,
  defaultModel,
  defaultAccess,
  onClose,
}: Props) {
  // Choices for a new session. An existing bee uses its own record instead.
  const [provider, setProvider] = useState<ProviderId>("claude");
  const [model, setModel] = useState(defaultModel ?? DEFAULT_MODELS.claude);
  const [effort, setEffort] = useState<string | undefined>(DEFAULT_EFFORT);
  const [access, setAccess] = useState<Access>(defaultAccess ?? "edits");
  const currentAccess = bee?.access ?? access;
  const [worktree, setWorktree] = useState(false);

  const currentProvider = bee?.provider ?? provider;
  const models = providers.find((p) => p.id === currentProvider)?.models ?? [];
  const currentModel = models.find((m) => m.id === (bee?.model ?? model));
  const currentEffort = (bee ? bee.effort : effort) ?? DEFAULT_EFFORT;
  const [modelRequest, setModelRequest] = useState(0);
  const [permissionsRequest, setPermissionsRequest] = useState(0);
  const [commandMenuRequest, setCommandMenuRequest] = useState(0);
  const [savedSessions, setSavedSessions] = useState<Bee[] | null>(null);
  const [resumeError, setResumeError] = useState("");
  const [showHistory, setShowHistory] = useState(false);
  const [draft, setDraft] = useState<{ text: string; images: ImageUpload[] }>();
  useEffect(() => setShowHistory(false), [bee?.id, bee?.transcriptStart]);
  const isQueen = bee?.role === "queen";
  const loadCommands = useCallback(
    () => rpc.request.listCommands(bee ? { beeId: bee.id } : { cwd, provider: currentProvider }),
    [bee?.id, currentProvider, cwd],
  );

  async function handleCommand(result: CommandResult | void) {
    if (!result) return;
    switch (result.action) {
      case "model": setModelRequest((n) => n + 1); break;
      case "permissions": setPermissionsRequest((n) => n + 1); break;
      case "diff":
        if (!onToggleCode) throw new Error("Open a project conversation to view its files and changes.");
        if (!codeOpen) onToggleCode();
        break;
      case "skills": setCommandMenuRequest((n) => n + 1); break;
      case "close":
        if (!onClose) throw new Error("This dedicated conversation cannot be closed with /exit.");
        onClose(); break;
      case "copy": await navigator.clipboard.writeText(result.text); break;
      case "open": {
        const saved = (await rpc.request.listBees({})).find((b) => b.id === result.beeId);
        if (saved) onCreated(saved);
        break;
      }
      case "resume":
        setResumeError("");
        setSavedSessions((await rpc.request.listBees({})).filter((b) => b.role === "worker" && b.cwd === cwd && b.provider === currentProvider && b.id !== bee?.id).sort((a, b) => b.updatedAt - a.updatedAt));
        break;
    }
  }

  async function submit(text: string, images: ImageUpload[]) {
    if (bee) {
      await handleCommand(await rpc.request.sendMessage({ beeId: bee.id, text, images }));
      return;
    }
    const command = text.trim().match(/^\/(model|reasoning|effort|permissions|approvals|diff|skills|resume|exit|quit)\s*$/)?.[1];
    if (command && images.length === 0) {
      const action = command === "reasoning" || command === "effort" ? "model"
        : command === "approvals" ? "permissions"
        : command === "exit" || command === "quit" ? "close" : command;
      await handleCommand({ action } as CommandResult);
      return;
    }
    if (/^\s*\/compact(?:\s|$)/.test(text))
      throw new Error("Send a message before compacting this session.");
    const created = await rpc.request.createBee({ cwd, provider, model, effort, access, worktree });
    onCreated(created);
    await handleCommand(await rpc.request.sendMessage({ beeId: created.id, text, images }));
  }

  // Rewinds to a user message and returns it, with its images ready to send again.
  async function rewindTo(block: Block) {
    if (!bee) throw new Error("This chat has no messages yet.");
    const { text, images } = await rpc.request.rewindBee({ beeId: bee.id, index: bee.blocks.indexOf(block) });
    const uploads = await Promise.all(
      images.map(async ({ name, mediaType, path }) => {
        const dataUrl = await rpc.request.readImage({ path });
        return { name, mediaType, data: dataUrl.split(",")[1] };
      }),
    );
    return { text, images: uploads };
  }

  function selectModel(nextProvider: ProviderId, nextModel: string) {
    if (nextProvider === currentProvider) {
      changeModel(nextModel);
      return;
    }
    if (bee) {
      rpc.request.switchProvider({ beeId: bee.id, provider: nextProvider, model: nextModel });
    } else {
      setProvider(nextProvider);
      setModel(nextModel);
      const info = providers.find((p) => p.id === nextProvider)?.models.find((m) => m.id === nextModel);
      setEffort(info?.efforts?.includes(DEFAULT_EFFORT) ? DEFAULT_EFFORT : info?.defaultEffort);
    }
  }

  // Keeps the effort when the new model has that level too. If not, it
  // falls back to the new model's default.
  function changeModel(next: string) {
    const info = models.find((m) => m.id === next);
    const keep = !currentEffort || info?.efforts?.includes(currentEffort);
    const nextEffort = keep ? currentEffort : info?.defaultEffort;
    if (bee) {
      rpc.request.setModel({ beeId: bee.id, model: next });
      if (!keep) rpc.request.setEffort({ beeId: bee.id, effort: nextEffort ?? null });
      return;
    }
    setModel(next);
    setEffort(nextEffort);
  }

  function changeAccess(next: Access) {
    if (bee) rpc.request.setAccess({ beeId: bee.id, access: next });
    else setAccess(next);
  }

  function changeEffort(next: string) {
    if (bee) rpc.request.setEffort({ beeId: bee.id, effort: next });
    else setEffort(next);
  }

  return (
    <main className="flex min-w-0 flex-1 flex-col">
      <ChatHeader bee={bee} cwd={cwd} codeOpen={codeOpen} onToggleCode={onToggleCode} />

      {!!bee?.transcriptStart && (
        <button type="button" onClick={() => setShowHistory((v) => !v)} className="mx-auto mt-2 rounded-md px-3 py-1 text-xs text-muted-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring">
          {showHistory ? "Hide earlier messages" : "Show saved messages from before /clear"}
        </button>
      )}
      <Transcript
        key={`${bee?.id}:${bee?.transcriptStart}:${showHistory}`}
        blocks={showHistory ? bee?.blocks ?? [] : bee?.blocks.slice(bee.transcriptStart ?? 0) ?? []}
        busy={!!bee?.busy && !bee?.compacting}
        empty={<EmptyChat isQueen={isQueen} cwd={cwd} onOpened={onCreated} />}
        onRewind={async (block) => setDraft(await rewindTo(block))}
        onEdit={async (block, text) => submit(text, (await rewindTo(block)).images)}
      />

      {/* Oldest request first. The next one shows after this one is answered. */}
      {bee?.permissionRequests[0] && (
        <div className="mx-auto w-full max-w-4xl px-6">
          <PermissionPrompt
            key={bee.permissionRequests[0].id}
            request={bee.permissionRequests[0]}
            onAnswer={(answer) =>
              rpc.request.answerPermission({
                beeId: bee.id,
                requestId: bee.permissionRequests[0].id,
                answer,
              })
            }
          />
        </div>
      )}

      <Composer
        placeholder={
          isQueen ? "Ask Queen Bee..." : bee?.busy ? "Steer the bee..." : "Message the bee..."
        }
        busy={!!bee?.busy}
        disabled={bee?.compacting}
        onSubmit={submit}
        draft={draft}
        onStop={() => bee && rpc.request.interrupt({ beeId: bee.id })}
        commandProvider={currentProvider}
        commandMenuRequest={commandMenuRequest}
        loadCommands={loadCommands}
        trailing={
          <ModelPicker
            providers={providers}
            openRequest={modelRequest}
            provider={currentProvider}
            model={bee?.model ?? model}
            disabled={bee?.busy || !active}
            onSelect={selectModel}
            effort={currentEffort ?? currentModel?.defaultEffort}
            efforts={currentModel?.efforts}
            onEffortChange={changeEffort}
          />
        }
      >
        {/* Queen Bee uses the same permission controls as every other session. */}
        <Picker
          label="Permissions"
          openRequest={permissionsRequest}
          showLabel
          disabled={!active}
          value={currentAccess}
          onChange={(v) => changeAccess(v as Access)}
          className={cn(
            currentAccess === "all" && "bg-destructive/10 text-destructive hover:bg-destructive/15",
          )}
          options={(Object.keys(ACCESS_LABELS) as Access[]).map((a) => ({
            value: a,
            label: ACCESS_LABELS[a],
          }))}
        />
        {!bee && canWorktree && (
          <Picker
            label="Workspace"
            disabled={!active}
            value={worktree ? "worktree" : "local"}
            onChange={(v) => setWorktree(v === "worktree")}
            options={[
              { value: "local", label: "Main folder" },
              { value: "worktree", label: "New worktree" },
            ]}
          />
        )}
        {bee && <ContextControl key={`${bee.id}:${bee.provider}`} bee={bee} active={active} />}
      </Composer>
      <Dialog.Root open={savedSessions !== null} onOpenChange={(open) => { if (!open) setSavedSessions(null); }}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60" />
          <Dialog.Content className="fixed top-1/2 left-1/2 z-50 w-[28rem] max-w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 rounded-xl border bg-popover p-4 text-popover-foreground shadow-lg">
            <div className="flex items-center justify-between gap-3">
              <Dialog.Title className="text-sm font-semibold">Resume a conversation</Dialog.Title>
              <Dialog.Close className="rounded-md px-2 py-1 text-xs hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring">Close</Dialog.Close>
            </div>
            <Dialog.Description className="mt-1 text-xs text-muted-foreground">Conversations saved in Hive for this project and provider.</Dialog.Description>
            <div className="mt-3 max-h-72 space-y-1 overflow-y-auto">
              {savedSessions?.map((saved) => (
                <button key={saved.id} type="button" className="flex w-full items-center justify-between gap-3 rounded-md p-2 text-left text-sm hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring" onClick={async () => {
                  try {
                    if (saved.archived) await rpc.request.unarchiveBee({ beeId: saved.id });
                    setSavedSessions(null);
                    onCreated(saved);
                  } catch { setResumeError("Could not open this conversation. Try again."); }
                }}>
                  <span className="min-w-0 truncate">{saved.title}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{timeAgo(saved.updatedAt)}{saved.archived ? " · Archived" : ""}</span>
                </button>
              ))}
              {savedSessions?.length === 0 && <p className="p-2 text-sm text-muted-foreground">No other saved conversations.</p>}
              {resumeError && <p role="alert" className="text-xs text-destructive">{resumeError}</p>}
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </main>
  );
}

type HeaderProps = { bee?: Bee; cwd: string; codeOpen?: boolean; onToggleCode?: () => void };

// The chat's top bar: its project and workspace, status and
// the Merge and code pane buttons. It doubles as the window's
// drag area, so the buttons opt out of dragging.
function ChatHeader({ bee, cwd, codeOpen, onToggleCode }: HeaderProps) {
  const isQueen = bee?.role === "queen";
  const project = cwd.split("/").pop();

  return (
    <header className="hive-toolbar electrobun-webkit-app-region-drag flex min-h-12 shrink-0 items-center gap-3 px-4 py-2">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        {isQueen ? <Crown className="size-4 shrink-0 text-primary" /> : <Folder aria-hidden className="size-4 shrink-0 text-muted-foreground" />}
        <span title={cwd} className="truncate text-sm font-semibold tracking-tight">
          {isQueen ? "Queen Bee" : project}
        </span>
        {!isQueen && (
          <span title={bee?.worktree?.branch ?? "Main folder"} className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
            {bee?.worktree ? (
              <>
                <GitBranch className="ml-1 size-3 shrink-0" />
                <span className="truncate">{bee.worktree.branch}</span>
              </>
            ) : "Main folder"}
          </span>
        )}
        {bee?.startedBy === "queen" && (
          <span title="Started by Queen Bee" className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
            <Crown aria-hidden className="size-3 text-primary" />
            Queen worker
          </span>
        )}
      </div>
      {bee && <StatusPill bee={bee} />}
      <div className="electrobun-webkit-app-region-no-drag flex items-center gap-1">
        {bee?.worktree && !bee.busy && (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => rpc.request.mergeBee({ beeId: bee.id })}
          >
            <GitMerge />
            Merge
          </Button>
        )}
        {onToggleCode && (
          <Button
            size="icon-sm"
            variant="ghost"
            className={cn(codeOpen && "bg-muted")}
            title="Files and changes"
            aria-label="Files and changes"
            aria-expanded={!!codeOpen}
            onClick={onToggleCode}
          >
            <PanelRight />
          </Button>
        )}
      </div>
    </header>
  );
}

// The bee's state as a small colored label.
function StatusPill({ bee }: { bee: Bee }) {
  const status = beeStatus(bee);
  return (
    <span
      role="status"
      className={cn(
        "shrink-0 rounded-full px-2 py-0.5 text-xs",
        status === "needs you" && "bg-ask/10 text-ask",
        status === "working" && "bg-primary/10 text-primary",
        status === "waiting" && "bg-muted text-muted-foreground",
      )}
    >
      {bee.compacting
        ? "Compacting context"
        : status === "needs you"
          ? "Needs approval"
          : status === "working" ? "Working" : "Ready"}
    </span>
  );
}

type EmptyProps = { isQueen: boolean; cwd: string; onOpened: (bee: Bee) => void };

// What an empty chat shows before the first message. A new session in a
// project also lists the newest Claude sessions run in a terminal there,
// so you can pick one up instead.
function EmptyChat({ isQueen, cwd, onOpened }: EmptyProps) {
  const terminal = useTerminalSessions(isQueen ? null : cwd);
  const [opening, setOpening] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (isQueen) {
    return (
      <div className="space-y-2 text-center">
        <Honeycomb className="mx-auto h-24 w-36" />
        <div className="font-heading text-2xl font-semibold">Queen Bee</div>
        <p className="max-w-sm text-sm text-muted-foreground">
          Talk through an idea, ask about any project, or hand off work. Queen Bee starts worker
          bees and tells you when they're done.
        </p>
      </div>
    );
  }
  // Parts rise in one after another, 60ms apart.
  const rise = (step: number) => ({ transitionDelay: `${step * 60}ms` });
  return (
    <div className="w-full max-w-md space-y-8">
      <div className="flex flex-col items-center gap-3 text-center">
        <div className="hive-rise" style={rise(0)}>
          <Honeycomb live className="h-20 w-32" />
        </div>
        <div className="hive-rise" style={rise(1)}>
          <div className="font-heading text-3xl font-semibold tracking-tight">New session</div>
          <span title={cwd} className="mt-2 inline-flex max-w-full items-center gap-1.5 rounded-full border bg-card px-3 py-1 text-xs text-muted-foreground">
            <Folder aria-hidden className="size-3.5 shrink-0" />
            <span className="truncate">{cwd.replace(/^\/Users\/[^/]+/, "~")}</span>
          </span>
        </div>
        <p style={rise(2)} className="hive-rise text-sm text-muted-foreground">
          Type below to start. <kbd className="rounded border bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">/</kbd> shows commands and skills.
        </p>
      </div>
      {terminal.length > 0 && (
        <div style={rise(3)} className="hive-rise space-y-1.5">
          <div className="flex items-center gap-1.5 px-1 text-xs text-muted-foreground">
            <Terminal className="size-3.5" />
            Or continue one from the terminal
          </div>
          <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
            {terminal.slice(0, 5).map((s) => (
              <button
                key={s.sessionId}
                className="group flex w-full items-center gap-3 border-b px-3 py-2.5 text-left text-sm transition-colors duration-150 last:border-b-0 hover:bg-muted/70 focus-visible:bg-muted/70 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
                title="Your next message continues this session."
                disabled={opening !== null}
                onClick={async () => {
                  setOpening(s.sessionId);
                  setError(null);
                  try {
                    onOpened(await rpc.request.openTerminalSession({ cwd, ...s }));
                  } catch {
                    setError("Couldn't open this session. Try again.");
                  } finally {
                    setOpening(null);
                  }
                }}
              >
                <Terminal aria-hidden className="size-3.5 shrink-0 text-muted-foreground transition-colors duration-150 group-hover:text-primary group-focus-visible:text-primary" />
                <span className="min-w-0 flex-1 truncate">
                  {opening === s.sessionId ? "Opening…" : s.title}
                </span>
                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                  {timeAgo(s.updatedAt)}
                </span>
                <ArrowRight aria-hidden className="size-3.5 shrink-0 -translate-x-1 text-muted-foreground opacity-0 transition-[opacity,transform] duration-150 ease-(--ease-out) group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100" />
              </button>
            ))}
          </div>
          {error && (
            <p role="alert" className="px-1 text-xs text-destructive">
              {error}
            </p>
          )}
          {terminal.length > 5 && (
            <p className="px-1 text-xs text-muted-foreground">
              More in the project's ... menu in the sidebar.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

type PickerProps = {
  openRequest?: number;
  label: string;
  showLabel?: boolean;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  disabled?: boolean;
  placeholder?: string;
  className?: string; // extra classes for the trigger
};

// A small, borderless select for the composer's footer.
function Picker({ openRequest, label, showLabel, value, onChange, options, disabled, placeholder, className }: PickerProps) {
  const [open, setOpen] = useState(false);
  useEffect(() => { if (openRequest && !disabled) setOpen(true); }, [openRequest]);
  useEffect(() => { if (disabled) setOpen(false); }, [disabled]);
  return (
    <Select open={open} onOpenChange={setOpen} value={value} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger
        aria-label={`${label}: ${options.find((o) => o.value === value)?.label ?? value}`}
        size="sm"
        className={cn(
          "h-7 border-0 bg-transparent px-2 text-xs shadow-none hover:bg-muted dark:bg-transparent",
          className,
        )}
      >
        {showLabel && <span className="text-muted-foreground">{label}:</span>}
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

import { Dialog } from "radix-ui";
import type { CommandResult } from "@shared/commands";
import { useCallback, useEffect, useState } from "react";
import { DEFAULT_EFFORT, DEFAULT_MODELS } from "@shared/config";
import { Folder, GitMerge, Compass, ListTodo, Bug } from "lucide-react";
import { Button } from "@/shared/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import { cn } from "@/shared/utils";
import {
  ACCESS_LABELS,
  type Access,
  type Bee,
  type Block,
  type ImageUpload,
  type ProviderId,
  type ProviderInfo,
} from "@shared/bee";
import { timeAgo } from "@/shared/format";
import { rpc } from "@/rpc";
import { ModelPicker } from "./composer/ModelPicker";
import { Honeycomb } from "./Honeycomb";
import { ContextControl } from "./composer/ContextControl";
import { Composer } from "./composer/Composer";
import { PermissionPrompt } from "./prompts/PermissionPrompt";
import { Transcript } from "./transcript/Transcript";
import { useBeeDraft } from "./useBees";
import { ConversationTodos } from "./ConversationTodos";
import {
  changeTodos,
  conversationTodosSchema,
  type ConversationTodo,
  type TodoChange,
} from "@shared/conversationTodos";

type Props = {
  draftKey?: string;
  active?: boolean;
  bee?: Bee; // undefined for a new session that hasn't started yet
  cwd: string; // the project folder, or ~/.hive for the Queen
  providers: ProviderInfo[];
  canWorktree: boolean; // the project is a git repo with commits
  onCreated: (bee: Bee) => void; // a new session got its first message
  onClose?: () => void;
  onShowChanges?: () => void; // /diff shows the project's Changes tab
  defaultModel?: string; // the Claude model a new session starts with
  defaultAccess?: Access; // what a new session may do without asking
  initialPrompt?: string; // fills the composer of a new session once, like a task to work on
};

// One chat: a session with a bee or the Queen, or a new session about to
// start. The first message of a new session creates the bee with the
// provider, model and workspace picked in the composer.
export function ChatPane({
  draftKey,
  active = true,
  bee,
  cwd,
  providers,
  canWorktree,
  onCreated,
  onShowChanges,
  defaultModel,
  defaultAccess,
  onClose,
  initialPrompt,
}: Props) {
  const streaming = useBeeDraft(bee?.id);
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
  const [draft, setDraft] = useState<
    { text: string; images: ImageUpload[] } | undefined
  >(() => (initialPrompt ? { text: initialPrompt, images: [] } : undefined));
  const [suggestion, setSuggestion] = useState<{ text: string }>();
  const todoDraftKey = `hive-discussion-draft:${cwd}:${draftKey ?? "new"}`;
  const [draftTodos, setDraftTodos] = useState<ConversationTodo[]>(() => {
    try {
      return conversationTodosSchema.parse(
        JSON.parse(localStorage.getItem(todoDraftKey) ?? "[]"),
      );
    } catch {
      return [];
    }
  });
  async function updateTodo(change: TodoChange) {
    if (bee) {
      await rpc.request.updateTodos({ beeId: bee.id, change });
      return;
    }
    const next = changeTodos(draftTodos, change);
    localStorage.setItem(todoDraftKey, JSON.stringify(next));
    setDraftTodos(next);
  }
  useEffect(() => setShowHistory(false), [bee?.id, bee?.transcriptStart]);
  const isQueen = bee?.role === "queen";
  const loadCommands = useCallback(
    () =>
      rpc.request.listCommands(
        bee ? { beeId: bee.id } : { cwd, provider: currentProvider },
      ),
    [bee?.id, currentProvider, cwd],
  );

  async function handleCommand(result: CommandResult | void) {
    if (!result) return;
    switch (result.action) {
      case "model":
        setModelRequest((n) => n + 1);
        break;
      case "permissions":
        setPermissionsRequest((n) => n + 1);
        break;
      case "diff":
        if (!onShowChanges)
          throw new Error("Open a project conversation to see its changes.");
        onShowChanges();
        break;
      case "skills":
        setCommandMenuRequest((n) => n + 1);
        break;
      case "close":
        if (!onClose)
          throw new Error(
            "This dedicated conversation cannot be closed with /exit.",
          );
        onClose();
        break;
      case "copy":
        await navigator.clipboard.writeText(result.text);
        break;
      case "open": {
        const saved = (await rpc.request.listBees({})).find(
          (b) => b.id === result.beeId,
        );
        if (saved) onCreated(saved);
        break;
      }
      case "resume":
        setResumeError("");
        setSavedSessions(
          (await rpc.request.listBees({}))
            .filter(
              (b) =>
                b.role === "worker" &&
                b.cwd === cwd &&
                b.provider === currentProvider &&
                b.id !== bee?.id,
            )
            .sort((a, b) => b.updatedAt - a.updatedAt),
        );
        break;
    }
  }

  async function submit(text: string, images: ImageUpload[]) {
    if (bee) {
      await handleCommand(
        await rpc.request.sendMessage({ beeId: bee.id, text, images }),
      );
      return;
    }
    const command = text
      .trim()
      .match(
        /^\/(model|reasoning|effort|permissions|approvals|diff|skills|resume|exit|quit)\s*$/,
      )?.[1];
    if (command && images.length === 0) {
      const action =
        command === "reasoning" || command === "effort"
          ? "model"
          : command === "approvals"
            ? "permissions"
            : command === "exit" || command === "quit"
              ? "close"
              : command;
      await handleCommand({ action } as CommandResult);
      return;
    }
    if (/^\s*\/compact(?:\s|$)/.test(text))
      throw new Error("Send a message before compacting this session.");
    const created = await rpc.request.createBee({
      cwd,
      provider,
      model,
      effort,
      access,
      worktree,
      todos: draftTodos,
    });
    localStorage.removeItem(todoDraftKey);
    onCreated(created);
    await handleCommand(
      await rpc.request.sendMessage({ beeId: created.id, text, images }),
    );
  }

  // Rewinds to a user message and returns it, with its images ready to send again.
  async function rewindTo(block: Block) {
    if (!bee) throw new Error("This chat has no messages yet.");
    const { text, images } = await rpc.request.rewindBee({
      beeId: bee.id,
      index: bee.blocks.indexOf(block),
    });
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
      rpc.request.switchProvider({
        beeId: bee.id,
        provider: nextProvider,
        model: nextModel,
      });
    } else {
      setProvider(nextProvider);
      setModel(nextModel);
      const info = providers
        .find((p) => p.id === nextProvider)
        ?.models.find((m) => m.id === nextModel);
      setEffort(
        info?.efforts?.includes(DEFAULT_EFFORT)
          ? DEFAULT_EFFORT
          : info?.defaultEffort,
      );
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
      if (!keep)
        rpc.request.setEffort({ beeId: bee.id, effort: nextEffort ?? null });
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

  const composer = (
    <Composer
      active={active}
      placeholder={
        isQueen
          ? "Ask Queen Bee..."
          : bee?.busy
            ? "Steer the bee..."
            : bee
              ? "Message the bee..."
              : "What would you like to work on?"
      }
      welcome={!bee}
      busy={!!bee?.busy}
      disabled={bee?.compacting}
      onSubmit={submit}
      draft={draft}
      draftKey={`hive-composer-draft:${bee?.id ?? todoDraftKey}`}
      suggestion={suggestion}
      onStop={() => bee && rpc.request.interrupt({ beeId: bee.id })}
      commandProvider={currentProvider}
      commandMenuRequest={commandMenuRequest}
      loadCommands={loadCommands}
      history={
        bee?.blocks?.flatMap((b) =>
          b.kind === "user" && b.text.trim() ? [b.text] : [],
        ) ?? []
      }
      trailing={
        <ModelPicker
          providers={providers}
          openRequest={modelRequest}
          provider={currentProvider}
          model={bee?.model ?? model}
          disabled={bee?.compacting || !active}
          busy={bee?.busy}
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
          currentAccess === "all" &&
            "bg-destructive/10 text-destructive hover:bg-destructive/15",
        )}
        options={(Object.keys(ACCESS_LABELS) as Access[]).map((a) => ({
          value: a,
          label:
            (currentProvider === "ollama" || currentProvider === "opencode") &&
            a === "auto"
              ? "Auto (edits only)"
              : ACCESS_LABELS[a],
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
      {bee && (
        <ContextControl
          key={`${bee.id}:${bee.provider}`}
          bee={bee}
          active={active}
        />
      )}
      {bee?.worktree && !bee.busy && (
        <Button
          size="sm"
          variant="ghost"
          disabled={!active}
          onClick={() => rpc.request.mergeBee({ beeId: bee.id })}
        >
          <GitMerge />
          Merge
        </Button>
      )}
    </Composer>
  );

  return (
    <main className="hive-chat-pane relative flex min-h-0 min-w-0 flex-1 flex-col">
      {!!bee?.transcriptStart && (
        <Button
          type="button"
          variant="quiet"
          size="xs"
          className="mx-auto mt-2 px-3 font-normal"
          onClick={() => setShowHistory((v) => !v)}
        >
          {showHistory
            ? "Hide earlier messages"
            : "Show saved messages from before /clear"}
        </Button>
      )}
      <Transcript
        beeId={bee?.id}
        providers={providers}
        sessionModel={currentModel?.name ?? bee?.model ?? model}
        key={`${bee?.id}:${bee?.transcriptStart}:${showHistory}`}
        blocks={
          showHistory
            ? (bee?.blocks ?? [])
            : (bee?.blocks.slice(bee.transcriptStart ?? 0) ?? [])
        }
        busy={!!bee?.busy && !bee?.compacting}
        draft={streaming}
        empty={
          <EmptyChat
            isQueen={isQueen}
            cwd={cwd}
            onPrompt={(text) => setSuggestion({ text })}
          >
            {!bee && composer}
          </EmptyChat>
        }
        onRewind={async (block) => setDraft(await rewindTo(block))}
        onEdit={async (block, text) =>
          submit(text, (await rewindTo(block)).images)
        }
      />

      {/* Oldest request first. The next one shows after this one is answered. */}
      {bee?.permissionRequests[0] && (
        <div className="hive-chat-column">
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

      <ConversationTodos
        sessionKey={bee?.id ?? todoDraftKey}
        items={bee ? (bee.todos ?? []) : draftTodos}
        active={active}
        onChange={updateTodo}
        onDiscuss={(text) =>
          setSuggestion({
            text: `Let's discuss this topic: ${text}\nHelp me think it through before implementing anything.`,
          })
        }
      />
      {bee && composer}
      <Dialog.Root
        open={savedSessions !== null}
        onOpenChange={(open) => {
          if (!open) setSavedSessions(null);
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60" />
          <Dialog.Content className="fixed top-1/2 left-1/2 z-50 w-[28rem] max-w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 rounded-xl border bg-popover p-4 text-popover-foreground shadow-lg">
            <div className="flex items-center justify-between gap-3">
              <Dialog.Title className="text-sm font-semibold">
                Resume a conversation
              </Dialog.Title>
              <Dialog.Close className="rounded-md px-2 py-1 text-xs hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring">
                Close
              </Dialog.Close>
            </div>
            <Dialog.Description className="mt-1 text-xs text-muted-foreground">
              Conversations saved in Hive for this project and provider.
            </Dialog.Description>
            <div className="mt-3 max-h-72 space-y-1 overflow-y-auto">
              {savedSessions?.map((saved) => (
                <button
                  key={saved.id}
                  type="button"
                  className="flex w-full items-center justify-between gap-3 rounded-md p-2 text-left text-sm hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
                  onClick={async () => {
                    try {
                      if (saved.archived)
                        await rpc.request.unarchiveBee({ beeId: saved.id });
                      setSavedSessions(null);
                      onCreated(saved);
                    } catch {
                      setResumeError(
                        "Could not open this conversation. Try again.",
                      );
                    }
                  }}
                >
                  <span className="min-w-0 truncate">{saved.title}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {timeAgo(saved.updatedAt)}
                    {saved.archived ? " · Archived" : ""}
                  </span>
                </button>
              ))}
              {savedSessions?.length === 0 && (
                <p className="p-2 text-sm text-muted-foreground">
                  No other saved conversations.
                </p>
              )}
              {resumeError && (
                <p role="alert" className="text-xs text-destructive">
                  {resumeError}
                </p>
              )}
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </main>
  );
}

type EmptyProps = {
  isQueen: boolean;
  cwd: string;
  onPrompt: (text: string) => void;
  children?: React.ReactNode;
};

const SESSION_STARTERS = [
  {
    icon: Compass,
    title: "Explore the project",
    prompt:
      "Help me understand this project. Explain its structure, main entry points, and how to run it.",
  },
  {
    icon: ListTodo,
    title: "Plan a change",
    prompt:
      "Help me plan a change to this project. Ask me what I want to build, then suggest a simple approach before making changes.",
  },
  {
    icon: Bug,
    title: "Find a bug",
    prompt:
      "Help me debug a problem in this project. Ask me about the symptoms and expected behavior, then investigate the cause.",
  },
];

// The welcome layout and starting prompts shown before the first message.
function EmptyChat({ isQueen, cwd, onPrompt, children }: EmptyProps) {
  if (isQueen) {
    return (
      <div className="space-y-2 text-center">
        <Honeycomb className="mx-auto h-24 w-36" />
        <div className="font-heading text-2xl font-semibold">Queen Bee</div>
        <p className="max-w-sm text-sm text-muted-foreground">
          Talk through an idea, ask about any project, or hand off work. Queen
          Bee starts worker bees and tells you when they're done.
        </p>
      </div>
    );
  }
  return (
    <section
      aria-label="Start a session"
      className="hive-session-start w-full max-w-[46rem]"
    >
      <div className="mb-4 flex flex-col items-center text-center">
        <div
          aria-hidden="true"
          className="hive-session-mark mb-3 flex size-9 items-center justify-center rounded-lg"
        >
          <svg
            viewBox="0 0 32 32"
            className="size-7 shrink-0 text-primary"
            fill="currentColor"
          >
            <path
              fillRule="evenodd"
              d="M16 2 28.124 9v14L16 30 3.876 23V9L16 2Zm0 8-5.196 3v6L16 22l5.196-3v-6L16 10Z"
            />
          </svg>
        </div>
        <h1 className="text-2xl leading-tight font-medium tracking-tight">
          Start something new
        </h1>
        <p className="mt-1 text-[0.8125rem] leading-relaxed text-muted-foreground">
          A question, an idea, a fix. Start here.
        </p>
        <span
          title={cwd}
          className="mt-2 inline-flex max-w-full items-center gap-1.5 text-xs text-muted-foreground"
        >
          <Folder aria-hidden className="size-3.5 shrink-0" />
          <span className="truncate">
            {cwd.replace(/^\/Users\/[^/]+/, "~")}
          </span>
        </span>
      </div>
      {children}
      <div className="hive-session-starters mt-3 flex flex-wrap items-center justify-center gap-1.5">
        {SESSION_STARTERS.map(({ icon: Icon, title, prompt }) => (
          <button
            key={title}
            type="button"
            onClick={() => onPrompt(prompt)}
            className="hive-session-starter inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-xs text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <Icon aria-hidden className="size-3.5" />
            {title}
          </button>
        ))}
      </div>
    </section>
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
function Picker({
  openRequest,
  label,
  showLabel,
  value,
  onChange,
  options,
  disabled,
  placeholder,
  className,
}: PickerProps) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (openRequest && !disabled) setOpen(true);
  }, [openRequest]);
  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);
  return (
    <Select
      open={open}
      onOpenChange={setOpen}
      value={value}
      onValueChange={onChange}
      disabled={disabled}
    >
      <SelectTrigger
        aria-label={`${label}: ${options.find((o) => o.value === value)?.label ?? value}`}
        className={cn(
          "h-7 border-0 bg-transparent px-2 text-xs shadow-none hover:bg-muted dark:bg-transparent",
          className,
        )}
      >
        {showLabel && (
          <span className="hive-picker-label text-muted-foreground">
            {label}:
          </span>
        )}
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

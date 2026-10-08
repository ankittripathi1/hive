import { useEffect, useState } from "react";
import { Archive, Crown, GitBranch, GitMerge, PanelRight, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  ACCESS_LABELS,
  emptyUsage,
  type Access,
  type Bee,
  type ImageUpload,
  type ProviderId,
  type ProviderInfo,
} from "../../shared/bee";
import { beeStatus, compactNumber } from "../lib/format";
import { rpc } from "../rpc";
import { Composer } from "./Composer";
import { PermissionPrompt } from "./PermissionPrompt";
import { Transcript } from "./Transcript";

type Props = {
  bee?: Bee; // undefined for a new session that hasn't started yet
  cwd: string; // the project folder, or ~/.hive for the Queen
  providers: ProviderInfo[];
  canWorktree: boolean; // the project is a git repo with commits
  onCreated: (bee: Bee) => void; // a new session got its first message
  codeOpen?: boolean; // the code pane is showing
  onToggleCode?: () => void; // shows the code pane button when set
  defaultModel?: string; // the Claude model a new session starts with
  defaultAccess?: Access; // what a new session may do without asking
};

// One chat: a session with a bee or the Queen, or a new session about to
// start. The first message of a new session creates the bee with the
// provider, model and workspace picked in the composer.
export function ChatPane({
  bee,
  cwd,
  providers,
  canWorktree,
  onCreated,
  codeOpen,
  onToggleCode,
  defaultModel,
  defaultAccess,
}: Props) {
  // Choices for a new session. An existing bee uses its own record instead.
  const [provider, setProvider] = useState<ProviderId>("claude");
  const [model, setModel] = useState(defaultModel ?? "sonnet");
  const [effort, setEffort] = useState<string | undefined>();
  const [access, setAccess] = useState<Access>(defaultAccess ?? "edits");
  const currentAccess = bee?.access ?? access;
  const [worktree, setWorktree] = useState(false);

  const currentProvider = bee?.provider ?? provider;
  const models = providers.find((p) => p.id === currentProvider)?.models ?? [];
  const currentModel = models.find((m) => m.id === (bee?.model ?? model));
  const currentEffort = bee ? bee.effort : effort;
  const isQueen = bee?.role === "queen";

  async function submit(text: string, images: ImageUpload[]) {
    if (bee) {
      await rpc.request.sendMessage({ beeId: bee.id, text, images });
      return;
    }
    const created = await rpc.request.createBee({ cwd, provider, model, effort, access, worktree });
    onCreated(created);
    await rpc.request.sendMessage({ beeId: created.id, text, images });
  }

  // A new provider has its own models, so pick its first one. For a running
  // bee this is a handoff: Bun moves the chat to the other provider.
  function changeProvider(next: ProviderId) {
    const first = providers.find((p) => p.id === next)?.models[0]?.id ?? "";
    if (bee) {
      rpc.request.switchProvider({ beeId: bee.id, provider: next, model: first });
      return;
    }
    setProvider(next);
    setModel(first);
    setEffort(undefined);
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

      <Transcript blocks={bee?.blocks ?? []} empty={<EmptyChat isQueen={isQueen} cwd={cwd} />} />

      {/* Oldest request first. The next one shows after this one is answered. */}
      {bee?.permissionRequests[0] && (
        <div className="mx-auto w-full max-w-3xl px-4">
          <PermissionPrompt
            key={bee.permissionRequests[0].id}
            request={bee.permissionRequests[0]}
            onAnswer={(answer) =>
              rpc.request.answerPermission({ beeId: bee.id, requestId: bee.permissionRequests[0].id, answer })
            }
          />
        </div>
      )}

      <Composer
        placeholder={isQueen ? "Ask the Queen..." : bee?.busy ? "Steer the bee..." : "Message the bee..."}
        busy={!!bee?.busy}
        onSubmit={submit}
        onStop={() => bee && rpc.request.interrupt({ beeId: bee.id })}
      >
        {!isQueen && (
          <Picker
            value={currentProvider}
            onChange={(v) => changeProvider(v as ProviderId)}
            disabled={bee?.busy}
            options={providers.map((p) => ({ value: p.id, label: p.name }))}
          />
        )}
        <Picker
          value={bee?.model ?? model}
          onChange={changeModel}
          disabled={bee?.busy}
          placeholder={models.length ? "Model" : "Loading models..."}
          options={models.map((m) => ({ value: m.id, label: m.name }))}
        />
        {/* Only for models that have effort levels. */}
        {!!currentModel?.efforts?.length && (
          <Picker
            value={currentEffort ?? currentModel.defaultEffort ?? ""}
            onChange={changeEffort}
            disabled={bee?.busy}
            placeholder="Default effort"
            options={currentModel.efforts.map((e) => ({ value: e, label: effortLabel(e) }))}
          />
        )}
        {/* The Queen's access is Hive's own rule, so it has no picker. */}
        {!isQueen && (
          <Picker
            value={currentAccess}
            onChange={(v) => changeAccess(v as Access)}
            className={cn(currentAccess === "all" && "bg-destructive/10 text-destructive hover:bg-destructive/15")}
            options={(Object.keys(ACCESS_LABELS) as Access[]).map((a) => ({ value: a, label: ACCESS_LABELS[a] }))}
          />
        )}
        {!bee && canWorktree && (
          <Picker
            value={worktree ? "worktree" : "local"}
            onChange={(v) => setWorktree(v === "worktree")}
            options={[
              { value: "local", label: "Main folder" },
              { value: "worktree", label: "New worktree" },
            ]}
          />
        )}
      </Composer>
    </main>
  );
}

type HeaderProps = { bee?: Bee; cwd: string; codeOpen?: boolean; onToggleCode?: () => void };

// The chat's top bar: what it is and where it works, its status and
// numbers, and the Merge and code pane buttons. It doubles as the window's
// drag area, so the buttons opt out of dragging.
function ChatHeader({ bee, cwd, codeOpen, onToggleCode }: HeaderProps) {
  const isQueen = bee?.role === "queen";
  const project = cwd.split("/").pop();

  return (
    <header className="electrobun-webkit-app-region-drag flex h-11 shrink-0 items-center gap-3 border-b px-4">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        {isQueen && <Crown className="size-4 shrink-0 text-primary" />}
        <span className="min-w-24 truncate font-heading text-[15px] font-semibold">{bee?.title ?? "New session"}</span>
        {!isQueen && (
          <span className="flex min-w-0 items-center gap-1 truncate text-xs text-muted-foreground">
            {project}
            {bee?.worktree && (
              <>
                <GitBranch className="ml-1 size-3" />
                {bee.worktree.branch}
              </>
            )}
          </span>
        )}
      </div>
      {bee && <StatusPill bee={bee} />}
      {/* The numbers need room. With the code pane open, they make way for the title. */}
      {bee && !codeOpen && <Stats bee={bee} />}
      <div className="electrobun-webkit-app-region-no-drag flex items-center gap-1">
        {bee?.worktree && !bee.busy && (
          <Button size="sm" variant="secondary" onClick={() => rpc.request.mergeBee({ beeId: bee.id })}>
            <GitMerge />
            Merge
          </Button>
        )}
        {bee && !isQueen && !bee.archived && (
          <Button size="icon-sm" variant="ghost" title="Archive: hide it, keep the transcript" onClick={() => rpc.request.archiveBee({ beeId: bee.id })}>
            <Archive />
          </Button>
        )}
        {bee && !isQueen && <DeleteButton beeId={bee.id} hasWorktree={!!bee.worktree} />}
        {onToggleCode && (
          <Button
            size="icon-sm"
            variant="ghost"
            className={cn(codeOpen && "bg-muted")}
            title="Files and changes"
            onClick={onToggleCode}
          >
            <PanelRight />
          </Button>
        )}
      </div>
    </header>
  );
}

// Deletes a bee after a second click within a few seconds, since it can't be
// undone: the transcript, the worktree and branch, and the saved session go.
function DeleteButton({ beeId, hasWorktree }: { beeId: string; hasWorktree: boolean }) {
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (!armed) return;
    const id = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(id);
  }, [armed]);

  if (!armed) {
    return (
      <Button size="icon-sm" variant="ghost" title="Delete this session" onClick={() => setArmed(true)}>
        <Trash2 />
      </Button>
    );
  }
  return (
    <Button size="sm" variant="destructive" onClick={() => rpc.request.deleteBee({ beeId })}>
      <Trash2 />
      {hasWorktree ? "Delete with its branch?" : "Delete for good?"}
    </Button>
  );
}

// The bee's state as a small colored label.
function StatusPill({ bee }: { bee: Bee }) {
  const status = beeStatus(bee);
  return (
    <span
      className={cn(
        "shrink-0 rounded-full px-2 py-0.5 text-xs",
        status === "needs you" && "bg-ask/10 text-ask",
        status === "working" && "bg-primary/10 text-primary",
        status === "waiting" && "bg-muted text-muted-foreground",
      )}
    >
      {status}
    </span>
  );
}

// Whole-session numbers in one quiet line: tokens, cache hit rate and cost.
// The hover title has the full breakdown.
function Stats({ bee }: { bee: Bee }) {
  const u = bee.usage ?? emptyUsage;
  const promptTokens = u.input + u.cacheRead + u.cacheWrite;
  const hit = promptTokens ? Math.round((u.cacheRead / promptTokens) * 100) : 0;
  const detail =
    `Input ${u.input.toLocaleString()}, output ${u.output.toLocaleString()}, ` +
    `cache read ${u.cacheRead.toLocaleString()}, cache write ${u.cacheWrite.toLocaleString()}`;

  return (
    <span className="hidden shrink-0 text-xs text-muted-foreground tabular-nums lg:inline" title={detail}>
      {compactNumber(promptTokens + u.output)} tokens · {hit}% cache · ${bee.costUsd.toFixed(2)}
    </span>
  );
}

// What an empty chat shows before the first message.
function EmptyChat({ isQueen, cwd }: { isQueen: boolean; cwd: string }) {
  if (isQueen) {
    return (
      <div className="space-y-2 text-center">
        <Crown className="mx-auto size-8 text-primary" />
        <div className="font-heading text-2xl font-semibold">The Queen</div>
        <p className="max-w-sm text-sm text-muted-foreground">
          Talk through an idea, ask about any project, or hand off work. The Queen starts worker bees and tells you
          when they're done.
        </p>
      </div>
    );
  }
  return (
    <div className="space-y-1 text-center">
      <div className="font-heading text-2xl font-semibold">New session</div>
      <p className="text-sm text-muted-foreground">in {cwd}</p>
    </div>
  );
}

// "xhigh" reads as "Extra high effort", "low" as "Low effort".
function effortLabel(effort: string): string {
  const name = effort === "xhigh" ? "Extra high" : effort.charAt(0).toUpperCase() + effort.slice(1);
  return `${name} effort`;
}

type PickerProps = {
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  disabled?: boolean;
  placeholder?: string;
  className?: string; // extra classes for the trigger
};

// A small, borderless select for the composer's footer.
function Picker({ value, onChange, options, disabled, placeholder, className }: PickerProps) {
  return (
    <Select value={value} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger
        size="sm"
        className={cn("h-7 border-0 bg-transparent px-2 text-xs shadow-none hover:bg-muted dark:bg-transparent", className)}
      >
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

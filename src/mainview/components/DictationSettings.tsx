import { useEffect, useId, useState } from "react";
import { Download, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { formatShortcut, heldModifiers, isModifierKey, shortcutFromEvent } from "@/lib/shortcut";
import {
  DICTATION_LANGUAGES,
  type Config,
  type DictationLanguage,
  type SettingsChange,
  type SpeechModelStatus,
} from "../../shared/config";
import { onSpeechModelProgress, rpc } from "../rpc";

const LANGUAGES = Object.keys(DICTATION_LANGUAGES) as DictationLanguage[];

// The Dictation section of Settings. Every change saves right away. It also
// shows which speech models are on this Mac, with a Download button for the
// ones that aren't.
export function DictationSettings({ settings, onSave }: {
  settings: Config;
  onSave: (change: SettingsChange) => Promise<void>;
}) {
  const prefix = useId();
  const [recording, setRecording] = useState(false);
  const [word, setWord] = useState("");
  const [models, setModels] = useState<Partial<Record<DictationLanguage, SpeechModelStatus>>>({});
  const [progress, setProgress] = useState<Partial<Record<DictationLanguage, number>>>({});
  const [modelError, setModelError] = useState("");

  useEffect(() => {
    rpc.request.speechModelStatus({}).then(setModels, () => setModelError("Couldn't check the speech models."));
    return onSpeechModelProgress(({ language, fraction }) => setProgress((p) => ({ ...p, [language]: fraction })));
  }, []);

  // While recording, the next key press becomes the dictation key. It listens
  // on the window because WebKit doesn't focus a button when it's clicked.
  // Capture runs first, so the old key doesn't start a dictation. Escape cancels.
  // Two or more modifiers let go without another key, like Control+Command,
  // become a modifiers-only key.
  useEffect(() => {
    if (!recording) return;
    let modifiers = "";
    function save(shortcut: string) {
      setRecording(false);
      void onSave({ dictationKey: shortcut });
    }
    function down(e: KeyboardEvent) {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") return setRecording(false);
      if (!isModifierKey(e)) return save(shortcutFromEvent(e)!);
      const held = heldModifiers(e);
      if (held.split("+").length > modifiers.split("+").length || !modifiers) modifiers = held;
    }
    function up(e: KeyboardEvent) {
      e.preventDefault();
      e.stopPropagation();
      if (isModifierKey(e) && modifiers.includes("+")) save(modifiers);
      else if (!heldModifiers(e)) modifiers = "";
    }
    window.addEventListener("keydown", down, true);
    window.addEventListener("keyup", up, true);
    return () => {
      window.removeEventListener("keydown", down, true);
      window.removeEventListener("keyup", up, true);
    };
  }, [recording, onSave]);

  async function download(language: DictationLanguage) {
    setModelError("");
    setModels((m) => ({ ...m, [language]: "downloading" }));
    try {
      const status = await rpc.request.downloadSpeechModel({ language });
      setModels((m) => ({ ...m, [language]: status }));
    } catch (err) {
      setModels((m) => ({ ...m, [language]: "supported" }));
      setModelError(err instanceof Error ? err.message : String(err));
    }
  }

  function addWords(text: string) {
    const added = text.split(",").map((w) => w.trim()).filter((w) => w && !settings.dictationWords.includes(w));
    if (added.length) void onSave({ dictationWords: [...settings.dictationWords, ...added] });
    setWord("");
  }

  return (
    <div className="space-y-8">
      <Row title="Dictation key" hint="Press this while Hive is focused to dictate into the open chat. Two modifiers alone work too, like ⌃ ⌘. ⌃ Space belongs to macOS for switching keyboards.">
        <button
          aria-label="Dictation key"
          aria-pressed={recording}
          onClick={() => setRecording((r) => !r)}
          className={cn(
            "h-9 min-w-32 rounded-md border bg-background px-3 font-mono text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
            recording && "border-primary text-muted-foreground",
          )}
        >
          {recording ? "Press keys…" : formatShortcut(settings.dictationKey)}
        </button>
      </Row>
      <Row title="Key mode" hint="Hold: talk while the key is down. Tap: press once to start, again to stop.">
        <div role="group" aria-label="Key mode" className="inline-flex rounded-lg border bg-secondary/30 p-1">
          {(["hold", "tap"] as const).map((mode) => (
            <button key={mode} aria-pressed={settings.dictationMode === mode} onClick={() => onSave({ dictationMode: mode })}
              className={cn("rounded-md px-4 py-1.5 text-sm capitalize outline-none focus-visible:ring-2 focus-visible:ring-ring", settings.dictationMode === mode ? "bg-background font-medium shadow-sm" : "text-muted-foreground hover:text-foreground")}>
              {mode}
            </button>
          ))}
        </div>
      </Row>
      <Row title="Language" hint="Hindi is written in Devanagari. English + Hindi writes Hindi words in English letters.">
        <Select value={settings.dictationLanguage} onValueChange={(v: DictationLanguage) => onSave({ dictationLanguage: v })}>
          <SelectTrigger aria-label="Language" className="w-48"><SelectValue /></SelectTrigger>
          <SelectContent>
            {LANGUAGES.map((l) => <SelectItem key={l} value={l}>{DICTATION_LANGUAGES[l]}</SelectItem>)}
          </SelectContent>
        </Select>
      </Row>
      <Row title="Remove filler words" hint="Drops “um”, “uh”, “hmm” and the like.">
        <input type="checkbox" role="switch" aria-label="Remove filler words" checked={settings.dictationRemoveFillers}
          onChange={(e) => onSave({ dictationRemoveFillers: e.target.checked })} className="size-4 accent-primary" />
      </Row>
      <Row title="Add a space after dictation" hint="So the next words you type or say don't stick to the last ones.">
        <input type="checkbox" role="switch" aria-label="Add a space after dictation" checked={settings.dictationAddSpace}
          onChange={(e) => onSave({ dictationAddSpace: e.target.checked })} className="size-4 accent-primary" />
      </Row>
      <section className="space-y-3 border-t pt-6">
        <div>
          <h2 className="text-base font-medium">Dictionary</h2>
          <p id={`${prefix}-words`} className="mt-1 text-sm text-muted-foreground">
            Names and terms the speech model should know, like project names. Press Enter or comma to add.
          </p>
        </div>
        <Input
          aria-label="Add a word"
          aria-describedby={`${prefix}-words`}
          placeholder="Add a word…"
          className="sm:w-72"
          value={word}
          onChange={(e) => (e.target.value.includes(",") ? addWords(e.target.value) : setWord(e.target.value))}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              addWords(word);
            }
          }}
        />
        {settings.dictationWords.length > 0 && (
          <ul className="flex flex-wrap gap-1.5">
            {settings.dictationWords.map((w) => (
              <li key={w} className="flex items-center gap-1 rounded-md border bg-secondary/40 py-0.5 pr-1 pl-2 text-sm">
                {w}
                <button aria-label={`Remove ${w}`} className="rounded p-0.5 text-muted-foreground hover:text-foreground"
                  onClick={() => onSave({ dictationWords: settings.dictationWords.filter((x) => x !== w) })}>
                  <X className="size-3" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="space-y-3 border-t pt-6">
        <div>
          <h2 className="text-base font-medium">Speech models</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Speech is turned into text on this Mac by Apple's models. Nothing is sent online.
          </p>
        </div>
        <ul className="divide-y rounded-lg border">
          {LANGUAGES.map((l) => {
            const status = models[l];
            return (
              <li key={l} className="flex h-12 items-center gap-3 px-4 text-sm">
                <span className="flex-1">{DICTATION_LANGUAGES[l]}</span>
                {status === "installed" && <span className="text-muted-foreground">Downloaded</span>}
                {status === "unsupported" && <span className="text-muted-foreground">Not available on this Mac</span>}
                {status === "downloading" && (
                  <span className="flex items-center gap-2 text-muted-foreground">
                    <Loader2 className="size-4 animate-spin" />
                    {progress[l] !== undefined ? `${Math.round(progress[l]! * 100)}%` : "Downloading"}
                  </span>
                )}
                {status === "supported" && (
                  <Button size="sm" variant="outline" onClick={() => download(l)}>
                    <Download /> Download
                  </Button>
                )}
                {!status && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
              </li>
            );
          })}
        </ul>
        {modelError && <p role="alert" className="text-sm text-destructive">{modelError}</p>}
      </section>
    </div>
  );
}

// One setting: its name and hint on the left, the control on the right.
function Row({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-6">
      <div>
        <h2 className="text-sm font-medium">{title}</h2>
        <p className="mt-0.5 text-sm text-muted-foreground">{hint}</p>
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

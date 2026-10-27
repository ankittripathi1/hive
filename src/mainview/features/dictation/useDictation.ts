import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Config, DictationEvent } from "@shared/config";
import {
    moveDictation,
    placeDictation,
    type DictationRegion,
} from "./dictation";
import { matchesShortcut, shortcutKey } from "./shortcut";
import { onDictationEvent, rpc } from "@/rpc";

// Dictation runs one at a time, into the active composer. This module holds
// that state; the hooks below connect it to the dictation key and to a composer.

type Phase = "idle" | "starting" | "listening" | "stopping";
// What a composer does with a dictation: note where it starts, then take events.
type Target = { begin: () => void; event: (event: DictationEvent) => void };

let target: Target | null = null; // the active composer
let live: {
    id: string;
    target: Target;
    done: Promise<void>;
    finish: () => void;
} | null = null;
let state = { phase: "idle" as Phase, level: 0, target: null as Target | null };
let settings: Config | null = null;
const listeners = new Set<() => void>();
const settingsListeners = new Set<() => void>();

function setState(change: Partial<typeof state>) {
    state = { ...state, ...change };
    listeners.forEach((l) => l());
}

function end() {
    live?.finish();
    live = null;
    setState({ phase: "idle", level: 0, target: null });
}

onDictationEvent((id, event) => {
    if (!live || live.id !== id) return;
    if (event.type === "level") return setState({ level: event.peak });
    if (event.type === "listening" && state.phase === "starting")
        setState({ phase: "listening" });
    live.target.event(event);
    if (event.type === "done" || event.type === "error") end();
});

export async function startDictation() {
    if (live || !target) return;
    let finish = () => {};
    const done = new Promise<void>((resolve) => (finish = resolve));
    const current = { id: crypto.randomUUID(), target, done, finish };
    live = current;
    target.begin();
    setState({ phase: "starting", target });
    try {
        await rpc.request.startDictation({ id: current.id });
    } catch (err) {
        if (live !== current) return;
        current.target.event({
            type: "error",
            message: err instanceof Error ? err.message : String(err),
        });
        end();
    }
}

// Stops listening. Resolves once the last words are in the composer.
export function stopDictation(): Promise<void> {
    if (!live) return Promise.resolve();
    if (state.phase !== "stopping") {
        setState({ phase: "stopping" });
        void rpc.request.stopDictation({});
    }
    return live.done;
}

export function toggleDictation() {
    if (live) void stopDictation();
    else void startDictation();
}

// Asks the app to show the Dictation settings, like when no model is downloaded.
export function openDictationSettings() {
    settingsListeners.forEach((l) => l());
}

// Listens for the dictation key while the Hive window is focused. Hold mode
// stops when the key (or one of its modifiers) is let go; Escape always stops.
export function useDictationKey(
    config: Config | null,
    onOpenSettings: () => void,
) {
    useEffect(() => {
        settingsListeners.add(onOpenSettings);
        return () => {
            settingsListeners.delete(onOpenSettings);
        };
    }, [onOpenSettings]);
    useEffect(() => {
        settings = config;
        if (!config) return;
        const shortcut = config.dictationKey;
        const hold = config.dictationMode === "hold";
        const modifiers: Record<string, string> = {
            Control: "Ctrl",
            Alt: "Alt",
            Shift: "Shift",
            Meta: "Meta",
        };
        function down(event: KeyboardEvent) {
            if (event.defaultPrevented || event.isComposing) return;
            if (event.key === "Escape" && live) {
                event.preventDefault();
                void stopDictation();
                return;
            }
            if (!matchesShortcut(event, shortcut)) return;
            event.preventDefault(); // Option+Space would type a non-breaking space
            if (event.repeat) return;
            if (hold) void startDictation();
            else toggleDictation();
        }
        function up(event: KeyboardEvent) {
            if (!hold || !live) return;
            const modifier = modifiers[event.key];
            if (
                event.code === shortcutKey(shortcut) ||
                (modifier && shortcut.split("+").includes(modifier))
            )
                void stopDictation();
        }
        function blur() {
            if (hold) void stopDictation();
        }
        window.addEventListener("keydown", down);
        window.addEventListener("keyup", up);
        window.addEventListener("blur", blur);
        return () => {
            window.removeEventListener("keydown", down);
            window.removeEventListener("keyup", up);
            window.removeEventListener("blur", blur);
        };
    }, [config]);
}

type ComposerParts = {
    active: boolean; // only the active composer takes dictation
    text: string;
    setText: (text: string) => void;
    selection: () => { from: number; to: number } | null;
    placeCaret: (at: number) => void;
};

// Connects a composer to dictation. Words go in at the caret, or at the end
// when the box isn't focused. `volatile` is the range of words the model may
// still change, shown grey. `userChange` must see every edit the user makes
// while dictating, so new words follow the caret.
export function useComposerDictation({
    active,
    text,
    setText,
    selection,
    placeCaret,
}: ComposerParts) {
    const textRef = useRef(text);
    textRef.current = text;
    const region = useRef<DictationRegion | null>(null);
    const speech = useRef({ final: "", volatile: "" });
    const volatileRef = useRef({ from: 0, to: 0 });
    const [volatile, setVolatile] = useState<{
        from: number;
        to: number;
    } | null>(null);
    const [error, setError] = useState("");
    const shared = useSyncExternalStore(
        (l) => {
            listeners.add(l);
            return () => listeners.delete(l);
        },
        () => state,
    );
    const me = useRef<Target | null>(null);

    function apply(finished: boolean) {
        const current = region.current;
        if (!current) return;
        const caret = selection()?.from ?? -1;
        const follow =
            caret >= current.start && caret <= current.start + current.length;
        const out = placeDictation(textRef.current, current, speech.current, {
            removeFillers: settings?.dictationRemoveFillers ?? true,
            addSpace: settings?.dictationAddSpace ?? true,
            finished,
        });
        textRef.current = out.text;
        region.current = out.region;
        volatileRef.current = out.volatile;
        setText(out.text);
        setVolatile(
            finished || out.volatile.from === out.volatile.to
                ? null
                : out.volatile,
        );
        if (follow)
            placeCaret(
                finished
                    ? out.region.start + out.region.length
                    : out.volatile.to,
            );
    }

    useEffect(() => {
        if (!active) return;
        const mine: Target = {
            begin() {
                const selected = selection();
                const start = selected ? selected.from : textRef.current.length;
                region.current = {
                    start,
                    length: selected ? selected.to - start : 0,
                    consumed: 0,
                };
                speech.current = { final: "", volatile: "" };
                setError("");
            },
            event(event) {
                if (event.type === "text") {
                    speech.current = {
                        final: event.final,
                        volatile: event.volatile,
                    };
                    apply(false);
                } else if (event.type === "done" || event.type === "error") {
                    speech.current = { ...speech.current, volatile: "" };
                    apply(true);
                    region.current = null;
                    setVolatile(null);
                    if (event.type === "error") setError(event.message);
                }
            },
        };
        me.current = mine;
        target = mine;
        return () => {
            if (target === mine) target = null;
        };
    }, [active]);

    const mine = shared.target !== null && shared.target === me.current;
    return {
        phase: mine ? shared.phase : ("idle" as Phase),
        level: mine ? shared.level : 0,
        volatile,
        error,
        clearError: () => setError(""),
        toggle: toggleDictation,
        // Returns the text the box should show after the user's edit.
        userChange(value: string, caret: number): string {
            if (!region.current) return value;
            const out = moveDictation(
                textRef.current,
                value,
                caret,
                volatileRef.current,
                speech.current.final.length,
            );
            region.current = out.region;
            volatileRef.current = { from: out.caret, to: out.caret };
            setVolatile(null);
            if (out.text !== value) placeCaret(out.caret);
            textRef.current = out.text;
            return out.text;
        },
        // Stops a live dictation and returns the composer text with its last words.
        async finish(): Promise<string> {
            await stopDictation();
            return textRef.current;
        },
    };
}

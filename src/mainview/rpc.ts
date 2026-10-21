import { Electroview } from "electrobun/view";
import type { TerminalEvent } from "../shared/terminal";
import type { Bee, PlanLimits, Project, ProviderInfo } from "../shared/bee";
import type { DictationEvent, DictationLanguage } from "../shared/config";
import type { HiveRPC } from "../shared/rpc";

const beeListeners = new Set<(bee: Bee) => void>();
const terminalListeners = new Set<(event: TerminalEvent) => void>();

export function onTerminalEvent(listener: (event: TerminalEvent) => void) {
  terminalListeners.add(listener);
  return () => { terminalListeners.delete(listener); };
}
const deletedListeners = new Set<(beeId: string) => void>();
const draftListeners = new Set<(beeId: string, text: string) => void>();
const limitsListeners = new Set<(limits: PlanLimits) => void>();
const projectsListeners = new Set<(projects: Project[]) => void>();
const skillListeners = new Set<() => void>();
const projectChangeListeners = new Set<(change: { cwd: string; tasks: boolean }) => void>();
const providerListeners = new Set<(providers: ProviderInfo[]) => void>();
const speechProgressListeners = new Set<(progress: { language: DictationLanguage; fraction: number }) => void>();
const dictationListeners = new Set<(id: string, event: DictationEvent) => void>();

export const rpc = Electroview.defineRPC<HiveRPC>({
  maxRequestTime: Infinity,
  handlers: {
    requests: {},
    messages: {
      terminalEvent: (event) => terminalListeners.forEach((listener) => listener(event)),
      beeUpdated: (bee) => beeListeners.forEach((l) => l(bee)),
      beeDraft: ({ beeId, text }) => draftListeners.forEach((l) => l(beeId, text)),
      beeDeleted: ({ beeId }) => deletedListeners.forEach((l) => l(beeId)),
      limitsUpdated: (limits) => limitsListeners.forEach((l) => l(limits)),
      projectsUpdated: (projects) => projectsListeners.forEach((l) => l(projects)),
      skillsChanged: () => skillListeners.forEach((l) => l()),
      projectChanged: (change) => projectChangeListeners.forEach((l) => l(change)),
      speechModelProgress: (progress) => speechProgressListeners.forEach((l) => l(progress)),
      dictationEvent: ({ id, event }) => dictationListeners.forEach((l) => l(id, event)),
    },
  },
});

new Electroview({ rpc });

export async function refreshProviders() {
  const providers = await rpc.request.listProviders({});
  providerListeners.forEach((listener) => listener(providers));
  return providers;
}

export function onProvidersUpdated(listener: (providers: ProviderInfo[]) => void) {
  providerListeners.add(listener);
  return () => { providerListeners.delete(listener); };
}

export function onSkillsChanged(listener: () => void) {
  skillListeners.add(listener);
  return () => { skillListeners.delete(listener); };
}

// Files changed in a project folder. `tasks` is true when some were under tasks/.
export function onProjectChanged(listener: (change: { cwd: string; tasks: boolean }) => void) {
  projectChangeListeners.add(listener);
  return () => { projectChangeListeners.delete(listener); };
}

// Speech model download progress, 0 to 1.
export function onSpeechModelProgress(listener: (progress: { language: DictationLanguage; fraction: number }) => void) {
  speechProgressListeners.add(listener);
  return () => { speechProgressListeners.delete(listener); };
}

// Events from the speech helper, tagged with the dictation's id.
export function onDictationEvent(listener: (id: string, event: DictationEvent) => void) {
  dictationListeners.add(listener);
  return () => { dictationListeners.delete(listener); };
}

// Subscribe to bee changes. Returns an unsubscribe function for useEffect.
export function onBeeUpdated(l: (bee: Bee) => void) {
  beeListeners.add(l);
  return () => {
    beeListeners.delete(l);
  };
}

// Subscribe to the replies bees are still writing. Returns an unsubscribe function.
export function onBeeDraft(l: (beeId: string, text: string) => void) {
  draftListeners.add(l);
  return () => {
    draftListeners.delete(l);
  };
}

// Subscribe to plan limit changes. Returns an unsubscribe function for useEffect.
export function onLimitsUpdated(l: (limits: PlanLimits) => void) {
  limitsListeners.add(l);
  return () => {
    limitsListeners.delete(l);
  };
}

// Subscribe to project list changes made in Bun, like the Queen adding one.
export function onProjectsUpdated(l: (projects: Project[]) => void) {
  projectsListeners.add(l);
  return () => {
    projectsListeners.delete(l);
  };
}

// Subscribe to bee deletions. Returns an unsubscribe function for useEffect.
export function onBeeDeleted(l: (beeId: string) => void) {
  deletedListeners.add(l);
  return () => {
    deletedListeners.delete(l);
  };
}

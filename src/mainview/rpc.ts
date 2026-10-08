import { Electroview } from "electrobun/view";
import type { Bee, PlanLimits, Project } from "../shared/bee";
import type { HiveRPC } from "../shared/rpc";

const beeListeners = new Set<(bee: Bee) => void>();
const deletedListeners = new Set<(beeId: string) => void>();
const limitsListeners = new Set<(limits: PlanLimits) => void>();
const projectsListeners = new Set<(projects: Project[]) => void>();

export const rpc = Electroview.defineRPC<HiveRPC>({
  maxRequestTime: Infinity,
  handlers: {
    requests: {},
    messages: {
      beeUpdated: (bee) => beeListeners.forEach((l) => l(bee)),
      beeDeleted: ({ beeId }) => deletedListeners.forEach((l) => l(beeId)),
      limitsUpdated: (limits) => limitsListeners.forEach((l) => l(limits)),
      projectsUpdated: (projects) => projectsListeners.forEach((l) => l(projects)),
    },
  },
});

new Electroview({ rpc });

// Subscribe to bee changes. Returns an unsubscribe function for useEffect.
export function onBeeUpdated(l: (bee: Bee) => void) {
  beeListeners.add(l);
  return () => {
    beeListeners.delete(l);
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

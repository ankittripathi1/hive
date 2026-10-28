import type { Runtime } from "./engines/types";

// The in-memory side of one bee: its live runtime and the flags and jobs tied
// to it. Nothing here is saved, so a restart starts every bee with a fresh one.
// BeeManager keeps one per bee for the bee's whole life.
export class LiveSession {
  runtime?: Runtime;
  // Goes up each time the runtime closes. Slow work saves it first and
  // compares after, to notice that the session changed under it.
  generation = 0;
  interrupted = false; // the user pressed Stop during this turn
  manualCompaction = false; // a compaction the user asked for is running
  reports: string[] = []; // worker reports held back until compaction ends
  draft?: string; // text the bee is still writing; saved as a block when it lands
  titleJob?: AbortController; // background title for a new session
  learningJob?: AbortController; // background skill learning after a turn

  // Ends the runtime and everything tied to it. Returns true if an unsaved
  // draft was dropped, so the caller can tell the UI to clear it.
  close(): boolean {
    this.titleJob?.abort();
    this.titleJob = undefined;
    this.learningJob?.abort();
    this.learningJob = undefined;
    this.interrupted = false;
    this.generation++;
    this.manualCompaction = false;
    this.reports = [];
    const hadDraft = this.takeDraft();
    // The runtime stays set while it closes, so its own exit event still counts.
    this.runtime?.close();
    this.runtime = undefined;
    return hadDraft;
  }

  // Drops the draft. Returns true if there was one.
  takeDraft(): boolean {
    const had = this.draft !== undefined;
    this.draft = undefined;
    return had;
  }
}

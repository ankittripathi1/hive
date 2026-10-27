import { afterEach, expect, test } from "bun:test";
import { observeTranscriptScroll } from "./transcriptScroll";

const originalObserver = globalThis.ResizeObserver;
afterEach(() => { globalThis.ResizeObserver = originalObserver; });

function setup() {
  let notifyResize = () => {};
  globalThis.ResizeObserver = class {
    constructor(callback: ResizeObserverCallback) { notifyResize = () => callback([], this); }
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  // Simulate the browser's clamped scroll position and independently scheduled
  // scroll/resize callbacks, including a scroll event delivered before resize.
  class Viewport extends EventTarget {
    clientWidth = 600;
    clientHeight = 400;
    scrollHeight = 2000;
    top = 0;
    get scrollTop() { return this.top; }
    set scrollTop(value: number) { this.top = Math.max(0, Math.min(value, this.scrollHeight - this.clientHeight)); }
    scrollTo(top: number) {
      this.scrollTop = top;
      this.dispatchEvent(new Event("scroll"));
    }
  }
  const viewport = new Viewport();
  const element = viewport as unknown as HTMLElement;
  const follower = observeTranscriptScroll(element, element, () => {});
  return { viewport, follower, resize: () => notifyResize() };
}

test("layout-induced scroll before ResizeObserver keeps the latest message pinned", () => {
  const { viewport, follower, resize } = setup();
  expect(viewport.scrollTop).toBe(1600);
  viewport.clientWidth = 450;
  viewport.scrollHeight = 2300;
  viewport.dispatchEvent(new Event("scroll"));
  resize();
  expect(follower.following).toBe(true);
  expect(viewport.scrollTop).toBe(1900);
  viewport.clientWidth = 900;
  viewport.scrollHeight = 1800;
  viewport.scrollTo(viewport.scrollTop);
  resize();
  expect(follower.following).toBe(true);
  expect(viewport.scrollTop).toBe(1400);
  follower.disconnect();
});

test("resizing while reading older messages does not jump to the bottom", () => {
  const { viewport, follower, resize } = setup();
  viewport.scrollTo(600);
  viewport.clientWidth = 900;
  viewport.scrollHeight = 1800;
  viewport.dispatchEvent(new Event("scroll"));
  resize();
  expect(follower.following).toBe(false);
  expect(viewport.scrollTop).toBe(600);
  follower.jumpToLatest();
  expect(viewport.scrollTop).toBe(1400);
  expect(follower.following).toBe(true);
  follower.disconnect();
});

test("composer resize and hidden-session events preserve following", () => {
  const { viewport, follower, resize } = setup();
  viewport.clientHeight = 300;
  viewport.dispatchEvent(new Event("scroll"));
  resize();
  expect(viewport.scrollTop).toBe(1700);
  viewport.clientHeight = 0;
  viewport.dispatchEvent(new Event("scroll"));
  resize();
  expect(follower.following).toBe(true);
  viewport.clientHeight = 400;
  resize();
  expect(viewport.scrollTop).toBe(1600);
  follower.disconnect();
});

test("scrolling up during a streamed reflow takes priority over following", () => {
  const { viewport, follower, resize } = setup();
  viewport.scrollHeight = 2200;
  viewport.dispatchEvent(Object.assign(new Event("wheel"), { deltaY: -120 }));
  viewport.scrollTo(1480);
  resize();
  expect(follower.following).toBe(false);
  expect(viewport.scrollTop).toBe(1480);
  viewport.scrollTo(1800);
  expect(follower.following).toBe(true);
  follower.disconnect();
});

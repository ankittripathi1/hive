import { describe, expect, test } from "bun:test";
import { parseMeta } from "./linkPreview";

describe("parseMeta", () => {
  test("prefers Open Graph tags and decodes entities", () => {
    const html = `<head><title>Fallback</title>
      <meta property="og:title" content="Montserrat &amp; its volcano">
      <meta name='description' content='Two thirds of the island left.'>
      <meta content="BBC" property="og:site_name">
      <meta property="article:published_time" content="2020-07-18T09:00:00Z"></head>`;
    expect(parseMeta(html)).toEqual({
      title: "Montserrat & its volcano",
      description: "Two thirds of the island left.",
      siteName: "BBC",
      published: "2020-07-18T09:00:00.000Z",
    });
  });

  test("falls back to <title> and skips bad dates", () => {
    expect(parseMeta(`<title>Plain page</title><meta name="date" content="soon">`)).toEqual({
      title: "Plain page",
      description: undefined,
      siteName: undefined,
      published: undefined,
    });
  });
});

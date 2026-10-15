import type { LinkPreview } from "../shared/linkPreview";

// One fetch per URL for the whole run. Failures cache as an empty preview,
// so a dead link isn't fetched again on every hover.
const cache = new Map<string, Promise<LinkPreview>>();

// The title, summary, site name and date of a web page, for citation cards.
export function linkPreview(url: string): Promise<LinkPreview> {
  if (!/^https?:\/\//i.test(url)) return Promise.resolve({});
  let preview = cache.get(url);
  if (!preview) {
    preview = load(url).catch(() => ({}));
    cache.set(url, preview);
  }
  return preview;
}

async function load(url: string): Promise<LinkPreview> {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(5000),
    headers: { accept: "text/html", "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Hive" },
  });
  if (!response.ok || !response.headers.get("content-type")?.includes("html") || !response.body) return {};
  return parseMeta(await readStart(response.body, 256 * 1024));
}

// Meta tags live in the head, so the start of the page is enough.
async function readStart(body: ReadableStream<Uint8Array>, limit: number) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let html = "";
  while (html.length < limit) {
    const { done, value } = await reader.read();
    if (done) break;
    html += decoder.decode(value, { stream: true });
  }
  void reader.cancel();
  return html;
}

// Reads Open Graph, Twitter and plain meta tags, plus <title>.
export function parseMeta(html: string): LinkPreview {
  const meta = new Map<string, string>();
  for (const [tag] of html.matchAll(/<meta\s[^>]*>/gi)) {
    const attrs = new Map<string, string>();
    for (const [, name, , double, single] of tag.matchAll(/([a-z:-]+)\s*=\s*("([^"]*)"|'([^']*)')/gi)) {
      attrs.set(name.toLowerCase(), double ?? single ?? "");
    }
    const key = (attrs.get("property") ?? attrs.get("name") ?? attrs.get("itemprop"))?.toLowerCase();
    const content = attrs.get("content");
    if (key && content && !meta.has(key)) meta.set(key, decode(content).trim());
  }
  const pick = (...keys: string[]) => keys.map((key) => meta.get(key)).find(Boolean);
  const titleTag = /<title[^>]*>([^<]*)<\/title>/i.exec(html)?.[1];
  const date = pick("article:published_time", "datepublished", "date", "pubdate", "og:updated_time");
  const published = date && !Number.isNaN(Date.parse(date)) ? new Date(date).toISOString() : undefined;
  return {
    title: pick("og:title", "twitter:title") ?? (titleTag ? decode(titleTag).trim() : undefined),
    description: pick("og:description", "description", "twitter:description"),
    siteName: pick("og:site_name", "application-name"),
    published,
  };
}

function decode(text: string) {
  return text
    .replace(/&#x([\da-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&(amp|quot|apos|lt|gt|nbsp);/g, (_, name) => ({ amp: "&", quot: "\"", apos: "'", lt: "<", gt: ">", nbsp: " " })[name as "amp"]);
}

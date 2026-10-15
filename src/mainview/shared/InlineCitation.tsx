import { useEffect, useState } from "react";
import { HoverCard } from "radix-ui";
import { ArrowLeft, ArrowRight, Globe } from "lucide-react";
import type { LinkPreview } from "../../shared/linkPreview";
import { rpc } from "@/rpc";
import { siteLabel, type Source } from "./citations";

// A pill after a sentence naming its source, with "+2" when it cites more.
// Hovering shows a card for each source; the arrows page between them.
// Clicking the pill or a card's title opens the page in the browser.
export function InlineCitation({ sources: json }: { sources: string }) {
  const sources: Source[] = JSON.parse(json);
  const [index, setIndex] = useState(0);
  const source = sources[index];
  const open = (url: string) => void rpc.request.openExternal({ url });

  return (
    <HoverCard.Root openDelay={120} closeDelay={150} onOpenChange={(isOpen) => !isOpen && setIndex(0)}>
      <HoverCard.Trigger asChild>
        <button
          type="button"
          onClick={() => open(sources[0].url)}
          className="mx-1 inline-flex h-5 max-w-44 translate-y-[-1px] items-center gap-1 rounded-full bg-muted px-1.5 align-middle text-[0.6875rem] leading-none text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-foreground data-[state=open]:text-background"
        >
          <Favicon url={sources[0].url} />
          <span className="truncate">{siteLabel(sources[0].url)}</span>
          {sources.length > 1 && <span className="shrink-0 opacity-60">+{sources.length - 1}</span>}
        </button>
      </HoverCard.Trigger>
      <HoverCard.Portal>
        <HoverCard.Content
          side="bottom"
          align="start"
          sideOffset={6}
          collisionPadding={12}
          className="z-50 w-80 rounded-xl border bg-popover p-4 text-popover-foreground shadow-lg outline-none"
        >
          {sources.length > 1 && (
            <div className="mb-3 flex items-center gap-1 text-muted-foreground">
              <PageButton label="Previous source" disabled={index === 0} onClick={() => setIndex(index - 1)}><ArrowLeft /></PageButton>
              <PageButton label="Next source" disabled={index === sources.length - 1} onClick={() => setIndex(index + 1)}><ArrowRight /></PageButton>
              <span className="ml-auto text-xs tabular-nums">{index + 1}/{sources.length}</span>
            </div>
          )}
          <SourceCard key={source.url} source={source} onOpen={() => open(source.url)} />
        </HoverCard.Content>
      </HoverCard.Portal>
    </HoverCard.Root>
  );
}

// One source's details. The page's own title and summary load on first show.
function SourceCard({ source, onOpen }: { source: Source; onOpen: () => void }) {
  const preview = useLinkPreview(source.url);
  const fallbackTitle = source.text && !/^https?:\/\//i.test(source.text) ? source.text : source.url;
  const date = preview?.published && new Date(preview.published).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Favicon url={source.url} />
        <span className="truncate">{preview?.siteName ?? siteLabel(source.url)}</span>
      </div>
      <button type="button" onClick={onOpen} className="mt-2 block text-left text-sm leading-snug font-medium hover:underline focus-visible:underline focus-visible:outline-none">
        {preview?.title ?? fallbackTitle}
      </button>
      {preview === undefined ? (
        <div aria-hidden className="mt-2 space-y-1.5">
          <div className="h-2.5 w-full animate-pulse rounded bg-muted" />
          <div className="h-2.5 w-2/3 animate-pulse rounded bg-muted" />
        </div>
      ) : (
        preview.description && <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-muted-foreground">{preview.description}</p>
      )}
      {date && <p className="mt-3 text-xs text-muted-foreground">{date}</p>}
    </div>
  );
}

function PageButton({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick} className="grid size-6 place-items-center rounded-md hover:bg-muted hover:text-foreground disabled:opacity-30 disabled:hover:bg-transparent [&>svg]:size-3.5">
      {children}
    </button>
  );
}

// The site's own icon, or a globe when it has none.
function Favicon({ url }: { url: string }) {
  const [failed, setFailed] = useState(false);
  let src = "";
  try { src = `${new URL(url).origin}/favicon.ico`; } catch { /* Not a URL; show the globe. */ }
  if (failed || !src) return <Globe aria-hidden className="size-3 shrink-0" />;
  return <img src={src} alt="" aria-hidden onError={() => setFailed(true)} className="size-3 shrink-0 rounded-full bg-white" />;
}

// Previews stay for the whole session, so paging back is instant.
const previews = new Map<string, Promise<LinkPreview>>();

// undefined while loading, then the page's metadata ({} when it has none).
function useLinkPreview(url: string) {
  const [preview, setPreview] = useState<LinkPreview>();
  useEffect(() => {
    let current = true;
    let request = previews.get(url);
    if (!request) {
      request = rpc.request.linkPreview({ url }).catch(() => ({}));
      previews.set(url, request);
    }
    request.then((result) => current && setPreview(result));
    return () => { current = false; };
  }, [url]);
  return preview;
}

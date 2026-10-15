import { useEffect, useState } from "react";
import type { Block, ImageRef } from "../../../shared/bee";
import { PROVIDER_NAMES } from "../../../shared/bee";
import { rpc } from "@/rpc";
import { ZoomableImage } from "./ImageLightbox";
import { Markdown } from "@/shared/Markdown";
import { ProviderIcon } from "@/shared/ProviderIcon";
import { ToolCard } from "./ToolCard";

// Draws one transcript block.
export function BlockRow({ block: b }: { block: Block }) {
  switch (b.kind) {
    case "user":
      return (
        <div className="ml-auto w-fit max-w-[80%] space-y-2 rounded-2xl rounded-br-sm bg-bubble px-3.5 py-2.5">
          {b.images && b.images.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {b.images.map((img) => (
                <Attachment key={img.path} image={img} />
              ))}
            </div>
          )}
          {b.text && <div className="whitespace-pre-wrap">{b.text}</div>}
        </div>
      );
    case "text":
      return <Markdown>{b.text}</Markdown>;
    case "tool":
      return <ToolCard block={b} />;
    case "note":
      if (b.provider && b.model)
        return (
          <div
            className="flex items-center gap-3 py-1 text-xs text-muted-foreground"
            title={b.text}
          >
            <span aria-hidden="true" className="h-px min-w-4 flex-1 bg-border" />
            <span className="flex min-w-0 max-w-[80%] items-center gap-1.5">
              <ProviderIcon provider={b.provider} />
              <span className="min-w-0 break-words">
                Switched to <span className="font-medium text-foreground">{b.model}</span> ·{" "}
                {PROVIDER_NAMES[b.provider]}
              </span>
            </span>
            <span aria-hidden="true" className="h-px min-w-4 flex-1 bg-border" />
          </div>
        );
      return <div className="text-center text-xs text-muted-foreground">{b.text}</div>;
    case "report":
      // Hive itself writing to the agent: a report to the Queen, or a request
      // to a bee (like "commit your changes"). Not typed by the user.
      return (
        <div className="rounded-r-xl border-l-2 border-primary bg-primary/5 px-3.5 py-2.5 text-[0.8125rem] text-muted-foreground">
          <div className="mb-1 text-[0.6875rem] font-semibold tracking-widest text-primary uppercase">
            From Hive
          </div>
          <Markdown>{b.text}</Markdown>
        </div>
      );
  }
}

// Saved images, loaded once per app run. Transcripts redraw often, and
// reading the same file from Bun each time would be wasteful.
const imageCache = new Map<string, Promise<string>>();

// An image the user attached to a message, loaded from ~/.hive/attachments.
function Attachment({ image }: { image: ImageRef }) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    if (!imageCache.has(image.path))
      imageCache.set(image.path, rpc.request.readImage({ path: image.path }));
    imageCache.get(image.path)!.then(setSrc, () => setSrc(null));
  }, [image.path]);

  if (!src) return <div className="size-24 rounded-md bg-background/40" />;
  return (
    <ZoomableImage
      src={src}
      alt={image.name}
      className="max-h-48 max-w-64 rounded-md object-contain"
    />
  );
}

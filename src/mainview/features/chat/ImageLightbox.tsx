import { useState } from "react";
import { Dialog } from "radix-ui";
import { X } from "lucide-react";

// Radix keeps focus inside the preview and restores it to the thumbnail on close.
export function ZoomableImage({ src, alt, className }: {
  src: string;
  alt: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [instant, setInstant] = useState(false);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button
          type="button"
          title="Click to enlarge"
          aria-label={`Enlarge ${alt}`}
          className="cursor-zoom-in rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
          onClick={(event) => setInstant(event.detail === 0)}
        >
          <img src={src} alt={alt} className={className} />
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay data-instant={instant} className="hive-image-backdrop fixed inset-0 z-50 bg-black/80" />
        <Dialog.Content
          aria-describedby={undefined}
          data-instant={instant}
          className="hive-image-preview pointer-events-none fixed inset-0 z-50 flex items-center justify-center p-8 outline-none"
          onEscapeKeyDown={() => setInstant(true)}
          onPointerDownOutside={() => setInstant(false)}
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setInstant(false);
              setOpen(false);
            }
          }}
        >
          <Dialog.Title className="sr-only">{alt || "Image preview"}</Dialog.Title>
          <img
            src={src}
            alt={alt}
            className="pointer-events-auto max-h-full max-w-full cursor-zoom-out rounded-lg object-contain shadow-2xl"
            onClick={() => { setInstant(false); setOpen(false); }}
          />
          <Dialog.Close asChild>
            <button
              type="button"
              title="Close"
              aria-label="Close image preview"
              className="pointer-events-auto absolute top-4 right-4 rounded-full bg-black/50 p-2 text-white outline-none hover:bg-black/70 focus-visible:ring-2 focus-visible:ring-white"
              onClick={(event) => setInstant(event.detail === 0)}
            >
              <X className="size-5" />
            </button>
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

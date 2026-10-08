import { useLayoutEffect, useRef, useState } from "react";
import { ArrowUp, Paperclip, Square, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ImageUpload } from "../../shared/bee";

type Props = {
  placeholder: string;
  busy: boolean; // the bee is working: show Stop, and sending steers it
  onSubmit: (text: string, images: ImageUpload[]) => void;
  onStop: () => void;
  children?: React.ReactNode; // pickers shown in the footer, like the model
};

// The image types the engines accept. Bun checks again before saving.
const IMAGE_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp"];

// An image waiting in the composer, with a data URL for its thumbnail.
type Pending = ImageUpload & { preview: string };

// The message box at the bottom of a chat. Enter sends, Shift+Enter adds a
// line. It grows with the text up to a limit. Images can be pasted, dropped
// on it, or picked with the paperclip; they show as thumbnails until sent.
// The footer holds the pickers on the left and Send (or Stop) on the right.
export function Composer({ placeholder, busy, onSubmit, onStop, children }: Props) {
  const [text, setText] = useState("");
  const [images, setImages] = useState<Pending[]>([]);
  const [dragging, setDragging] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);

  // Fit the height to the text, between one line and about 12 lines.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 260)}px`;
  }, [text]);

  // Reads image files into the pending list. Other files are ignored.
  async function addFiles(files: Iterable<File>) {
    const read = [...files].filter((f) => IMAGE_TYPES.includes(f.type)).map(readImage);
    const added = await Promise.all(read);
    setImages((prev) => [...prev, ...added]);
  }

  function send() {
    if (!text.trim() && images.length === 0) return;
    onSubmit(
      text,
      images.map(({ preview: _preview, ...upload }) => upload),
    );
    setText("");
    setImages([]);
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-4">
      <div
        className={cn(
          "rounded-2xl border border-input bg-card shadow-[0_12px_30px_-14px_rgba(120,80,20,0.35)] focus-within:border-primary/50",
          dragging && "border-primary/60 bg-primary/5",
        )}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          addFiles(e.dataTransfer.files);
        }}
      >
        {images.length > 0 && (
          <div className="flex flex-wrap gap-2 px-3 pt-3">
            {images.map((img, i) => (
              <div key={i} className="group relative">
                <img src={img.preview} alt={img.name} className="size-16 rounded-md border object-cover" />
                <button
                  title="Remove"
                  className="absolute -top-1.5 -right-1.5 hidden rounded-full border bg-card p-0.5 group-hover:block"
                  onClick={() => setImages((prev) => prev.filter((_, j) => j !== i))}
                >
                  <X className="size-3" />
                </button>
              </div>
            ))}
          </div>
        )}
        <textarea
          ref={box}
          rows={1}
          value={text}
          placeholder={placeholder}
          onChange={(e) => setText(e.target.value)}
          onPaste={(e) => {
            // Only take over the paste when it holds images; text pastes as usual.
            const files = [...e.clipboardData.files].filter((f) => IMAGE_TYPES.includes(f.type));
            if (files.length === 0) return;
            e.preventDefault();
            addFiles(files);
          }}
          onKeyDown={(e) => {
            // isComposing: don't send while an input method is still building a word.
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              send();
            }
          }}
          className="block w-full resize-none bg-transparent px-4 pt-3 pb-1 text-sm outline-none placeholder:text-muted-foreground"
        />
        <div className="flex items-center gap-1 px-2 pb-2">
          <Button size="icon-sm" variant="ghost" title="Attach images" onClick={() => picker.current?.click()}>
            <Paperclip />
          </Button>
          <input
            ref={picker}
            type="file"
            accept={IMAGE_TYPES.join(",")}
            multiple
            hidden
            onChange={(e) => {
              if (e.target.files) addFiles(e.target.files);
              e.target.value = ""; // so picking the same file again still works
            }}
          />
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1">{children}</div>
          {busy && (
            <Button size="icon-sm" variant="secondary" title="Stop the current turn" onClick={onStop}>
              <Square className="fill-current" />
            </Button>
          )}
          <Button
            size="icon-sm"
            title={busy ? "Send now to steer" : "Send"}
            disabled={!text.trim() && images.length === 0}
            onClick={send}
          >
            <ArrowUp />
          </Button>
        </div>
      </div>
      <div className="mt-1.5 px-2 text-[11.5px] text-muted-foreground">
        Enter to send · Shift+Enter for a new line · ⌘V pastes images
      </div>
    </div>
  );
}

// Reads a file as base64 for sending, and as a data URL for its thumbnail.
function readImage(file: File): Promise<Pending> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const preview = reader.result as string;
      resolve({ name: file.name || "pasted image", mediaType: file.type, data: preview.split(",")[1], preview });
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

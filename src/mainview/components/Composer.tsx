import { useState } from "react";
import { Input } from "@/components/ui/input";

type Props = { placeholder: string; onSubmit: (text: string) => void };

// The message box. Enter sends the text and clears the box.
export function Composer({ placeholder, onSubmit }: Props) {
  const [text, setText] = useState("");

  function send() {
    if (!text.trim()) return;
    onSubmit(text);
    setText("");
  }

  return (
    <footer className="border-t p-3">
      <Input
        placeholder={placeholder}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && send()}
      />
    </footer>
  );
}

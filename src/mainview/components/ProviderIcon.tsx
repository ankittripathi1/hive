import claude from "../assets/providers/claude.svg";
import codex from "../assets/providers/codex.svg";
import ollama from "../assets/providers/ollama.svg";
import opencode from "../assets/providers/opencode.svg";
import opencodeDark from "../assets/providers/opencode-dark.svg";
import type { ProviderId } from "../../shared/bee";
import { cn } from "@/lib/utils";

// Asset sources and license details live in assets/providers/README.md.
const icons = { claude, codex, ollama, opencode } satisfies Record<ProviderId, string>;

export function ProviderIcon({
  provider,
  className,
}: {
  provider: ProviderId;
  className?: string;
}) {
  return (
    <>
      <img
        src={icons[provider]}
        alt=""
        aria-hidden="true"
        className={cn(
          "size-5 shrink-0 object-contain",
          provider === "ollama" && "dark:invert",
          provider === "opencode" && "dark:hidden",
          className,
        )}
      />
      {provider === "opencode" && (
        <img
          src={opencodeDark}
          alt=""
          aria-hidden="true"
          className={cn("hidden size-5 shrink-0 object-contain dark:block", className)}
        />
      )}
    </>
  );
}

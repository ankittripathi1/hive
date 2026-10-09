import claude from "../assets/providers/claude.svg";
import codex from "../assets/providers/codex.svg";
import type { ProviderId } from "../../shared/bee";
import { cn } from "@/lib/utils";

// Provider marks from MonoCode; the asset folder includes its MIT notice.
const icons: Record<ProviderId, string> = { claude, codex };

export function ProviderIcon({
  provider,
  className,
}: {
  provider: ProviderId;
  className?: string;
}) {
  return (
    <img
      src={icons[provider]}
      alt=""
      aria-hidden="true"
      className={cn("size-5 shrink-0", className)}
    />
  );
}

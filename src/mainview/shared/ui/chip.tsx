import * as React from "react"
import { cn } from "@/shared/utils"

// ChaiUI's outlined meta chip, for small labels like task tags. Grey by
// default; pass text and border color classes to tint it. No fill.
function Chip({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="chip"
      className={cn(
        "inline-flex items-center gap-1 rounded border border-border px-2 py-0.5 text-[11px] leading-4 whitespace-nowrap text-muted-foreground [&>svg]:size-3",
        className
      )}
      {...props}
    />
  )
}

export { Chip }

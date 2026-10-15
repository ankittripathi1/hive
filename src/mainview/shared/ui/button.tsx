import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { ArrowUpRight } from "lucide-react"
import { Slot } from "radix-ui"
import { cn } from "@/shared/utils"

// ChaiUI's buttons (ui.chaicode.com), drawn with Hive's palette colors.
// - `soft` is the default: the primary color, for normal actions.
// - `solid` has asymmetric corners. Use it once per screen, for the main
//   action. It carries ArrowUpRight unless `iconRight={null}`.
// - `outline` mirrors those corners and sits beside `solid`.
// - `muted` is a quiet filled button; `ghost` has no fill until hover.
// - `danger` is only for confirming something that can't be undone.
const buttonVariants = cva(
  "inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 text-sm font-medium whitespace-nowrap transition-colors duration-200 outline-none select-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        soft: "rounded-md bg-primary font-semibold text-primary-foreground hover:bg-primary/90",
        solid: "btn-asym bg-foreground text-background hover:bg-foreground/85",
        outline: "btn-asym-mirror border border-border bg-transparent text-foreground hover:bg-accent aria-expanded:bg-accent",
        muted: "rounded-md bg-secondary font-montserrat text-secondary-foreground hover:bg-accent aria-expanded:bg-accent",
        ghost: "rounded-md text-foreground hover:bg-accent hover:text-accent-foreground aria-expanded:bg-accent dark:hover:bg-accent/50",
        danger: "rounded-md bg-red-600 font-semibold text-white hover:bg-red-600/90 dark:bg-red-500 dark:hover:bg-red-500/90",
      },
      size: {
        xs: "h-6 gap-1 px-2 text-xs [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 gap-1.5 px-3",
        md: "h-9 px-4",
        lg: "h-10 px-6",
        icon: "size-9",
        "icon-sm": "size-8",
      },
    },
    defaultVariants: {
      variant: "soft",
      size: "md",
    },
  }
)

type ButtonProps = React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
    // An icon after the label. `solid` defaults to ArrowUpRight; pass null to drop it.
    iconRight?: React.ReactNode
  }

function Button({ className, variant, size, asChild = false, iconRight, children, ...props }: ButtonProps) {
  const Comp = asChild ? Slot.Root : "button"
  const icon = iconRight === undefined && variant === "solid" && size !== "icon" && size !== "icon-sm" ? <ArrowUpRight /> : iconRight
  return (
    <Comp data-slot="button" data-variant={variant ?? "soft"} className={cn(buttonVariants({ variant, size }), className)} {...props}>
      <Slot.Slottable>{children}</Slot.Slottable>
      {icon ? (
        <span aria-hidden="true" className="-ml-1 inline-flex">
          {icon}
        </span>
      ) : null}
    </Comp>
  )
}

export { Button, buttonVariants }

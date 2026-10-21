import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { Slot } from "radix-ui"
import { cn } from "@/shared/utils"

// Variants:
// - `soft` is the default: the primary color, for normal actions.
// - `solid` is a dark button. Use it once per screen, for the main action.
// - `outline` sits beside a filled button. `muted` is a gray filled button.
// - `ghost` has no fill until hover.
// - `quiet` is `ghost` with a muted icon or label. Use it for icon buttons in toolbars and rows.
// - `danger` is only for confirming something that can't be undone.
// Pass `rounded` for a pill shape.
const buttonVariants = cva(
  "inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors duration-150 outline-none select-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        soft: "bg-primary font-semibold text-primary-foreground hover:bg-primary/90",
        solid: "bg-foreground text-background hover:bg-foreground/90",
        outline: "border border-border bg-background text-foreground shadow-xs hover:bg-accent aria-expanded:bg-accent",
        muted: "bg-secondary font-montserrat text-secondary-foreground hover:bg-accent aria-expanded:bg-accent",
        ghost: "text-foreground hover:bg-accent hover:text-accent-foreground aria-expanded:bg-accent dark:hover:bg-accent/50",
        quiet: "text-muted-foreground hover:bg-accent hover:text-foreground data-[state=open]:bg-accent data-[state=open]:text-foreground aria-pressed:bg-accent aria-pressed:text-foreground disabled:opacity-30",
        danger: "bg-red-600 font-semibold text-white hover:bg-red-600/90 dark:bg-red-500 dark:hover:bg-red-500/90",
      },
      size: {
        xs: "h-6 gap-1 rounded-md px-2 text-xs [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 gap-1.5 px-3",
        md: "h-9 px-4",
        lg: "h-10 px-6",
        icon: "size-9",
        // All icon buttons in toolbars and rows are icon-sm (28px). icon-xs is for tight inline spots.
        "icon-sm": "size-7 rounded-md",
        "icon-xs": "size-6 rounded-md [&_svg:not([class*='size-'])]:size-3.5",
      },
      rounded: { true: "rounded-full" },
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
  }

// Forwards its ref, so Radix triggers (asChild) can anchor menus and popovers to it.
const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant, size, rounded, asChild = false, ...props },
  ref,
) {
  const Comp = asChild ? Slot.Root : "button"
  return (
    <Comp
      ref={ref}
      data-slot="button"
      data-variant={variant ?? "soft"}
      className={cn(buttonVariants({ variant, size, rounded }), className)}
      {...props}
    />
  )
})

export { Button, buttonVariants }

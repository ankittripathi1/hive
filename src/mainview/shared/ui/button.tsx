import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { Slot } from "radix-ui"
import { cn } from "@/shared/utils"

// Raised look, after Kobra's button (kobra.systems). Four layers:
// a darker edge, a light rim along the top, a soft top-to-bottom shade,
// and a soft shadow under the button. Pressing moves it down 1px.
const raised = {
  // Edge: a see-through black border darkens whatever fill sits under it.
  edge: "border border-black/30",
  // Shade: a light-to-clear gradient on top of the bg color.
  shade: "bg-linear-to-b from-white/12 to-transparent",
  // Rim + lift: inset top highlight, faint inner ring, then two drop shadows.
  shadow:
    "shadow-[inset_0_1px_0_rgb(255_255_255/0.16),inset_0_0_0_1px_rgb(255_255_255/0.04),0_1px_2px_rgb(0_0_0/0.18),0_4px_12px_-4px_rgb(0_0_0/0.28)]",
  press: "motion-safe:active:translate-y-px active:shadow-[inset_0_1px_0_rgb(255_255_255/0.1),0_1px_1px_rgb(0_0_0/0.2)]",
}
const raisedFill = cn(raised.edge, raised.shade, raised.shadow, raised.press)

// Light version for buttons on the page color: a normal border and a small shadow.
const raisedLight =
  "border border-border bg-background shadow-[inset_0_1px_0_rgb(255_255_255/0.5),0_1px_2px_rgb(0_0_0/0.06)] motion-safe:active:translate-y-px active:shadow-none"

// Variants:
// - `soft` is the default: the primary color, for normal actions.
// - `solid` is the dark Kobra button. Use it once per screen, for the main action.
// - `outline` sits beside a filled button. `muted` is a gray filled button.
// - `ghost` has no fill until hover, and never looks raised.
// - `quiet` is `ghost` with a muted icon or label. Use it for icon buttons in toolbars and rows.
// - `danger` is only for confirming something that can't be undone.
// Pass `flat` to drop the raised look, and `rounded` for a pill shape.
const buttonVariants = cva(
  "inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg text-sm font-medium whitespace-nowrap transition-[color,background-color,box-shadow,translate] duration-150 outline-none select-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        soft: cn(raisedFill, "bg-primary font-semibold text-primary-foreground hover:bg-primary/90"),
        solid: cn(raisedFill, "bg-foreground text-background hover:bg-foreground/90"),
        outline: cn(raisedLight, "text-foreground hover:bg-accent aria-expanded:bg-accent"),
        muted: cn(raisedLight, "bg-secondary font-montserrat text-secondary-foreground hover:bg-accent aria-expanded:bg-accent"),
        ghost: "text-foreground hover:bg-accent hover:text-accent-foreground aria-expanded:bg-accent dark:hover:bg-accent/50",
        quiet: "text-muted-foreground hover:bg-accent hover:text-foreground data-[state=open]:bg-accent data-[state=open]:text-foreground aria-pressed:bg-accent aria-pressed:text-foreground disabled:opacity-30",
        danger: cn(raisedFill, "bg-red-600 font-semibold text-white hover:bg-red-600/90 dark:bg-red-500 dark:hover:bg-red-500/90"),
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
      // Later classes win in cn(), so these override the variant's layers.
      flat: { true: "bg-none shadow-none active:translate-y-0 active:shadow-none" },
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
  { className, variant, size, flat, rounded, asChild = false, ...props },
  ref,
) {
  const Comp = asChild ? Slot.Root : "button"
  return (
    <Comp
      ref={ref}
      data-slot="button"
      data-variant={variant ?? "soft"}
      className={cn(buttonVariants({ variant, size, flat, rounded }), className)}
      {...props}
    />
  )
})

export { Button, buttonVariants }

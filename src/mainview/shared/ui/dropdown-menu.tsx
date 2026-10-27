import * as React from "react"
import { cn } from "@/shared/utils"
import { DropdownMenu as DropdownMenuPrimitive } from "radix-ui"
import { ChevronRightIcon } from "lucide-react"

// A small menu that opens from a button, like the "..." menus in the sidebar.
// Use DropdownMenu > DropdownMenuTrigger (asChild) + DropdownMenuContent > DropdownMenuItem.
// For a submenu: DropdownMenuSub > DropdownMenuSubTrigger + DropdownMenuSubContent.
// Styled like ChaiUI's menu: frosted glass, a thin border, no shadow.

const DropdownMenu = DropdownMenuPrimitive.Root
const DropdownMenuTrigger = DropdownMenuPrimitive.Trigger
const DropdownMenuSub = DropdownMenuPrimitive.Sub

// The frosted panel and its rows. Select uses them too, so all menus match.
const menuPanel =
  "z-50 min-w-44 overflow-x-hidden overflow-y-auto rounded-lg border border-border bg-popover/80 p-1.5 text-popover-foreground backdrop-blur-lg motion-safe:data-[state=open]:animate-chai-fade"
const menuItem =
  "relative flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-sm outline-none select-none transition-colors duration-150 focus:bg-accent/60 focus:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 [&_svg]:text-muted-foreground"

function DropdownMenuContent({
  className,
  sideOffset = 6,
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Content>) {
  return (
    <DropdownMenuPrimitive.Portal>
      <DropdownMenuPrimitive.Content
        sideOffset={sideOffset}
        className={cn(menuPanel, "max-h-(--radix-dropdown-menu-content-available-height)", className)}
        {...props}
      />
    </DropdownMenuPrimitive.Portal>
  )
}

// One menu row. `destructive` colors it red, for things like Delete.
function DropdownMenuItem({
  className,
  destructive,
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Item> & { destructive?: boolean }) {
  return (
    <DropdownMenuPrimitive.Item
      className={cn(
        menuItem,
        destructive && "text-destructive focus:bg-destructive/10 focus:text-destructive [&_svg]:text-destructive",
        className,
      )}
      {...props}
    />
  )
}

// A row that opens a submenu to the side, with a chevron.
function DropdownMenuSubTrigger({
  className,
  children,
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.SubTrigger>) {
  return (
    <DropdownMenuPrimitive.SubTrigger className={cn(menuItem, "data-[state=open]:bg-accent/60", className)} {...props}>
      {children}
      <ChevronRightIcon className="ml-auto" />
    </DropdownMenuPrimitive.SubTrigger>
  )
}

function DropdownMenuSubContent({ className, ...props }: React.ComponentProps<typeof DropdownMenuPrimitive.SubContent>) {
  return (
    <DropdownMenuPrimitive.Portal>
      <DropdownMenuPrimitive.SubContent className={cn(menuPanel, className)} {...props} />
    </DropdownMenuPrimitive.Portal>
  )
}

function DropdownMenuSeparator({ className, ...props }: React.ComponentProps<typeof DropdownMenuPrimitive.Separator>) {
  return <DropdownMenuPrimitive.Separator className={cn("-mx-1.5 my-1.5 h-px bg-border", className)} {...props} />
}

// The parts a list of menu items needs. DropdownMenu and ContextMenu each give
// a set, so one list of items can render in a "..." menu and a right-click menu.
type MenuParts = {
  Item: React.ComponentType<{
    destructive?: boolean
    disabled?: boolean
    title?: string
    className?: string
    onSelect?: (event: Event) => void
    children?: React.ReactNode
  }>
  Separator: React.ComponentType
  Sub: React.ComponentType<{ children?: React.ReactNode }>
  SubTrigger: React.ComponentType<{ children?: React.ReactNode }>
  SubContent: React.ComponentType<{ className?: string; onClick?: React.MouseEventHandler; children?: React.ReactNode }>
}

const dropdownMenuParts: MenuParts = {
  Item: DropdownMenuItem,
  Separator: DropdownMenuSeparator,
  Sub: DropdownMenuSub,
  SubTrigger: DropdownMenuSubTrigger,
  SubContent: DropdownMenuSubContent,
}

export type { MenuParts }
export {
  dropdownMenuParts,
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
  menuPanel,
  menuItem,
}

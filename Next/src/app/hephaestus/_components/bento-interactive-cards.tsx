"use client"

import * as React from "react"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Alert,
  AlertBody,
  AlertHeader,
  AlertIcon,
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
  Button,
  CALENDAR_SYSTEMS,
  Calendar,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ColorSelector,
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
  DataTable,
  Dialog,
  DialogCancel,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DragLift,
  DragLiftGroup,
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
  Dropdown,
  DropdownContent,
  DropdownItem,
  DropdownTrigger,
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
  Input,
  InputCode,
  InputCodeGroup,
  InputCodeSeparator,
  InputCodeSlot,
  Kbd,
  KbdGroup,
  MultiSelectList,
  NUMBERING_SYSTEMS,
  NUMBER_FORMAT_STYLES,
  NumberOdometer,
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
  RadialMenu,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  Skeleton,
  Spinner,
  SwipeActions,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  TextDecode,
  ToastStack,
  ToastStackItem,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  useHephaestusI18n,
} from "@NamelessLiberty/hephaestus"
import { IconArchive, IconHome, IconSettings, IconStar, IconTrash } from "@NamelessLiberty/hephaestus/icons"

interface TransactionRow extends Record<string, unknown> {
  id: string
  merchant: string
  category: string
  amount: number
}

const TRANSACTIONS: TransactionRow[] = [
  { id: "t1", merchant: "Blue Bottle Coffee", category: "Food & Drink", amount: -6.5 },
  { id: "t2", merchant: "Stripe Payout", category: "Income", amount: 4200.0 },
  { id: "t3", merchant: "Whole Foods", category: "Groceries", amount: -142.3 },
  { id: "t4", merchant: "Uber Technologies", category: "Transport", amount: -24.1 },
  { id: "t5", merchant: "Netflix", category: "Entertainment", amount: -19.99 },
]

export function OverlaysFrostCard() {
  const [radialOpen, setRadialOpen] = React.useState(false)
  const anchorRef = React.useRef<HTMLButtonElement>(null)

  return (
    <Card className="break-inside-avoid">
      <CardHeader>
        <CardTitle>Frosted Overlays</CardTitle>
        <CardDescription>Every floating surface uses .frost translucent glass.</CardDescription>
      </CardHeader>
      <CardContent className="gap-2 flex flex-wrap">
        <Dialog>
          <DialogTrigger variant="outline" size="s">
            Dialog
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>System Settings</DialogTitle>
              <DialogDescription>Frosted modal with focus trap and Escape dismissal.</DialogDescription>
            </DialogHeader>
            <Input aria-label="Workspace" placeholder="Workspace name" />
            <DialogFooter>
              <DialogCancel>Cancel</DialogCancel>
              <Button variant="primary">Save</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Sheet>
          <SheetTrigger variant="outline" size="s">
            Sheet
          </SheetTrigger>
          <SheetContent side="right">
            <SheetHeader>
              <SheetTitle>Inspector</SheetTitle>
              <SheetDescription>Slide-over panel anchored to logical end edge.</SheetDescription>
            </SheetHeader>
          </SheetContent>
        </Sheet>

        <Drawer>
          <DrawerTrigger className="touch-target pressable h-7 px-3 text-xs font-medium inline-flex items-center rounded-(--radius-md) border border-border text-foreground hover:bg-accent">Drawer</DrawerTrigger>
          <DrawerContent side="bottom">
            <DrawerHeader>
              <DrawerTitle>Quick Actions</DrawerTitle>
              <DrawerDescription>Drag down past threshold to dismiss with momentum.</DrawerDescription>
            </DrawerHeader>
            <DrawerFooter>
              <DrawerClose className="touch-target pressable h-8 px-3.5 text-sm font-medium inline-flex items-center justify-center rounded-(--radius-md) border border-border">Done</DrawerClose>
            </DrawerFooter>
          </DrawerContent>
        </Drawer>

        <Dropdown>
          <DropdownTrigger variant="outline" size="s">
            Dropdown
          </DropdownTrigger>
          <DropdownContent>
            <DropdownItem>Profile</DropdownItem>
            <DropdownItem>Settings</DropdownItem>
            <DropdownItem variant="destructive">Sign out</DropdownItem>
          </DropdownContent>
        </Dropdown>

        <Popover>
          <PopoverTrigger variant="outline" size="s">
            Popover
          </PopoverTrigger>
          <PopoverContent>
            <PopoverHeader>
              <PopoverTitle>Material Glass</PopoverTitle>
              <PopoverDescription>Automatically falls back under reduced transparency.</PopoverDescription>
            </PopoverHeader>
          </PopoverContent>
        </Popover>

        <Tooltip>
          <TooltipTrigger>
            <span tabIndex={0} className="h-7 px-2.5 text-xs font-medium inline-flex items-center rounded-(--radius-md) border border-border">
              Tooltip
            </span>
          </TooltipTrigger>
          <TooltipContent>Frosted tooltip</TooltipContent>
        </Tooltip>

        <HoverCard>
          <HoverCardTrigger>
            <button type="button" className="h-7 px-2.5 text-xs font-medium inline-flex items-center rounded-(--radius-md) border border-border">
              Hover Card
            </button>
          </HoverCardTrigger>
          <HoverCardContent>Preview details rendered over translucent frost glass.</HoverCardContent>
        </HoverCard>

        <ContextMenu>
          <ContextMenuTrigger tabIndex={0} className="h-7 px-2.5 text-xs font-medium inline-flex cursor-context-menu items-center rounded-(--radius-md) border border-border">
            Right-Click
          </ContextMenuTrigger>
          <ContextMenuContent>
            <ContextMenuItem>Copy</ContextMenuItem>
            <ContextMenuItem>Duplicate</ContextMenuItem>
            <ContextMenuItem variant="destructive">Delete</ContextMenuItem>
          </ContextMenuContent>
        </ContextMenu>

        <Button ref={anchorRef} size="s" variant="outline" onClick={() => setRadialOpen((v) => !v)}>
          Radial Menu
        </Button>
        <RadialMenu
          open={radialOpen}
          onOpenChange={setRadialOpen}
          anchorRef={anchorRef}
          items={[
            { id: "home", label: "Home", icon: <IconHome className="size-4" /> },
            { id: "star", label: "Favorite", icon: <IconStar className="size-4" /> },
            { id: "settings", label: "Settings", icon: <IconSettings className="size-4" /> },
          ]}
        />
      </CardContent>
    </Card>
  )
}

export function DataTableCard() {
  return (
    <Card className="break-inside-avoid">
      <CardHeader>
        <CardTitle>Recent Transactions</CardTitle>
        <CardDescription>Sortable, multi-selectable & column-resizable.</CardDescription>
      </CardHeader>
      <CardContent>
        <DataTable
          data={TRANSACTIONS}
          getRowId={(r) => r.id}
          selectable
          columns={[
            { key: "merchant", header: "Merchant", label: "Merchant", sortable: true, width: 145, minWidth: 90 },
            { key: "category", header: "Category", label: "Category", sortable: true, width: 96, minWidth: 70 },
            {
              key: "amount",
              header: "Amount",
              label: "Amount",
              sortable: true,
              numeric: true,
              align: "end",
              width: 82,
              minWidth: 68,
              cell: (row) => <span className={row.amount >= 0 ? "font-medium text-positive" : "text-foreground"}>{row.amount >= 0 ? `+$${row.amount.toFixed(2)}` : `-$${Math.abs(row.amount).toFixed(2)}`}</span>,
            },
          ]}
        />
      </CardContent>
    </Card>
  )
}

export function SelectorsSearchCard() {
  const [query, setQuery] = React.useState("")
  const [color, setColor] = React.useState("#6050dc")
  const items = ["Vanguard S&P 500", "Apple Inc.", "Realty Income", "Microsoft Corp"]
  const filtered = items.filter((i) => i.toLowerCase().includes(query.toLowerCase()))

  return (
    <Card className="break-inside-avoid">
      <CardHeader>
        <CardTitle>Search, Select & Color</CardTitle>
        <CardDescription>Combobox, Select, Command & ColorSelector.</CardDescription>
      </CardHeader>
      <CardContent className="gap-3 flex flex-col">
        <Select defaultValue="etfs">
          <SelectTrigger aria-label="Asset filter">
            <SelectValue placeholder="Filter assets" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="stocks">Stocks</SelectItem>
            <SelectItem value="etfs">ETFs</SelectItem>
            <SelectItem value="reits">REITs</SelectItem>
          </SelectContent>
        </Select>
        <Combobox>
          <ComboboxInput aria-label="Search holdings" showClear onChange={(e) => setQuery(e.target.value)} />
          <ComboboxContent>
            <ComboboxList>
              {filtered.map((item) => (
                <ComboboxItem key={item} value={item}>
                  {item}
                </ComboboxItem>
              ))}
            </ComboboxList>
            {filtered.length === 0 ? <ComboboxEmpty /> : null}
          </ComboboxContent>
        </Combobox>
        <Command className="h-36">
          <CommandInput aria-label="Quick command" />
          <CommandList>
            <CommandGroup heading="Suggestions">
              <CommandItem selected>Open Settings</CommandItem>
              <CommandItem>Switch Theme</CommandItem>
              <CommandItem>Keyboard Shortcuts</CommandItem>
            </CommandGroup>
          </CommandList>
        </Command>
        <ColorSelector value={color} onValueChange={setColor} />
      </CardContent>
    </Card>
  )
}

export function MultiSelectAndDisclosureCard() {
  return (
    <Card className="break-inside-avoid">
      <CardHeader>
        <CardTitle>Multi-Select & Disclosure</CardTitle>
        <CardDescription>Space, Shift+Arrow, Ctrl+A & APG Accordion/Tabs.</CardDescription>
      </CardHeader>
      <CardContent className="gap-4 flex flex-col">
        <MultiSelectList
          label="Components"
          options={[
            { value: "tokens", label: "Onyx & Majorelle Tokens" },
            { value: "frost", label: "Frost Glass Overlays" },
            { value: "a11y", label: "WCAG 2.1 AA Compliance" },
            { value: "rtl", label: "52 Locales + RTL" },
          ]}
        />
        <Tabs defaultValue="general">
          <TabsList>
            <TabsTrigger value="general">General</TabsTrigger>
            <TabsTrigger value="security">Security</TabsTrigger>
          </TabsList>
          <TabsContent value="general">
            <Accordion type="single" defaultValue="q1">
              <AccordionItem value="q1">
                <AccordionTrigger>Default radius?</AccordionTrigger>
                <AccordionContent>12px via --radius-md with a cohesive hierarchy.</AccordionContent>
              </AccordionItem>
              <AccordionItem value="q2">
                <AccordionTrigger>Reduced transparency?</AccordionTrigger>
                <AccordionContent>Automatically falls back to solid high-contrast surfaces.</AccordionContent>
              </AccordionItem>
            </Accordion>
          </TabsContent>
          <TabsContent value="security">
            <p className="pt-2 text-xs text-muted-foreground">Focus trapping, Escape close, and live announcements built in.</p>
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  )
}

export function CalendarCard() {
  return (
    <Card className="break-inside-avoid">
      <CardHeader>
        <CardTitle>Upcoming Payments</CardTitle>
        <CardDescription>Follows the active locale, calendar & numbering system.</CardDescription>
      </CardHeader>
      <CardContent className="gap-3 flex flex-col items-center">
        <Calendar />
      </CardContent>
    </Card>
  )
}

const INTL_SAMPLE_DATE = new Date(Date.UTC(2026, 11, 23, 12, 0, 0))

export function IntlFormattingCard() {
  const { locale, dir, numberFormat, numberingSystem, calendarSystem, formatNumber, formatDate } = useHephaestusI18n()

  return (
    <Card className="break-inside-avoid">
      <CardHeader>
        <CardTitle>Intl Formatting</CardTitle>
        <CardDescription>
          {locale} ({dir.toUpperCase()}) · {numberFormat} · {numberingSystem} · {calendarSystem}
        </CardDescription>
      </CardHeader>
      <CardContent className="gap-3 text-xs flex flex-col">
        <div className="space-y-1.5 p-2.5 rounded-(--radius-sm) border border-border-subtle bg-muted">
          <p className="font-medium text-foreground">Number Formats</p>
          <div className="gap-1 grid grid-cols-2 tabular-nums">
            {NUMBER_FORMAT_STYLES.map((style) => (
              <div key={style} className="gap-2 flex items-center justify-between">
                <span className="text-muted-foreground">{style}</span>
                <span className="font-medium text-foreground">{formatNumber(style === "percent" ? 0.6425 : 12345.67, { style })}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-1.5 p-2.5 rounded-(--radius-sm) border border-border-subtle bg-muted">
          <p className="font-medium text-foreground">Numbering Systems</p>
          <div className="gap-1 flex flex-col tabular-nums">
            {NUMBERING_SYSTEMS.map((ns) => (
              <div key={ns.id} className="gap-2 flex items-center justify-between">
                <span className={ns.id === numberingSystem ? "font-semibold text-primary" : "text-muted-foreground"}>{ns.label}</span>
                <span className="font-medium text-foreground">{formatNumber(12345.67, { style: numberFormat, numberingSystem: ns.id })}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-1.5 p-2.5 rounded-(--radius-sm) border border-border-subtle bg-muted">
          <p className="font-medium text-foreground">Calendar Systems (13)</p>
          <div className="max-h-48 gap-1 scrollbar flex scrollbar-thin flex-col overflow-y-auto tabular-nums">
            {CALENDAR_SYSTEMS.map((cal) => (
              <div key={cal.id} className="gap-2 flex items-center justify-between">
                <span className={cal.id === calendarSystem ? "font-semibold text-primary" : "text-muted-foreground"}>{cal.label}</span>
                <span className="font-medium text-end text-foreground">{formatDate(INTL_SAMPLE_DATE, { calendar: cal.id, numberingSystem, dateStyle: "medium" })}</span>
              </div>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

export function GesturesFeedbackCard() {
  const [count, setCount] = React.useState(1248)
  const [lastSwipe, setLastSwipe] = React.useState("none")

  return (
    <Card className="break-inside-avoid">
      <CardHeader>
        <CardTitle>Gestures, Motion & Feedback</CardTitle>
        <CardDescription>DragLift, SwipeActions, ToastStack, Odometer & TextDecode.</CardDescription>
      </CardHeader>
      <CardContent className="gap-3 flex flex-col">
        <div className="px-3 py-2 flex items-center justify-between rounded-(--radius-sm) border border-border-subtle bg-muted">
          <div>
            <NumberOdometer value={count} size="m" />
            <p className="text-[11px] text-muted-foreground">
              <TextDecode text="ACTIVE SESSIONS" trigger="hover" />
            </p>
          </div>
          <Button size="xs" variant="outline" onClick={() => setCount((c) => c + 17)}>
            +17
          </Button>
        </div>

        <DragLiftGroup>
          <DragLift dragLabel="Demo card" snapBack>
            <p className="text-xs font-medium">DragLift (Pointer + Keyboard)</p>
            <p className="text-[11px] text-muted-foreground">Space to lift · Arrows to move · Esc to cancel</p>
          </DragLift>
        </DragLiftGroup>

        <SwipeActions
          leftActions={[{ id: "arc", label: "Archive", tone: "positive", icon: <IconArchive className="size-3.5" />, onAction: () => setLastSwipe("archived") }]}
          rightActions={[{ id: "del", label: "Delete", tone: "destructive", icon: <IconTrash className="size-3.5" />, onAction: () => setLastSwipe("deleted") }]}
        >
          <div className="px-3 py-2.5 text-xs rounded-(--radius-md) border border-border bg-surface">
            Swipe me · last: <span className="font-medium">{lastSwipe}</span>
          </div>
        </SwipeActions>

        <ToastStack>
          <ToastStackItem>Build succeeded · 0 errors</ToastStackItem>
          <ToastStackItem>10 themes verified AA</ToastStackItem>
        </ToastStack>

        <Alert priority="low">
          <AlertIcon />
          <div>
            <AlertHeader>All checks passing</AlertHeader>
            <AlertBody>52 locales & 6 device tiers verified.</AlertBody>
          </div>
        </Alert>
      </CardContent>
    </Card>
  )
}

export function UtilitiesCard() {
  return (
    <Card className="break-inside-avoid">
      <CardHeader>
        <CardTitle>Navigation, OTP & Loading</CardTitle>
        <CardDescription>Breadcrumb, Pagination, InputCode, Kbd, Skeleton & Spinner.</CardDescription>
      </CardHeader>
      <CardContent className="gap-4 flex flex-col">
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink href="#home">Home</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbLink href="#ui">UI</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>Playground</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>

        <InputCode maxLength={6}>
          <InputCodeGroup>
            <InputCodeSlot index={0} />
            <InputCodeSlot index={1} />
            <InputCodeSlot index={2} />
          </InputCodeGroup>
          <InputCodeSeparator />
          <InputCodeGroup>
            <InputCodeSlot index={3} />
            <InputCodeSlot index={4} />
            <InputCodeSlot index={5} />
          </InputCodeGroup>
        </InputCode>

        <Pagination>
          <PaginationContent>
            <PaginationItem>
              <PaginationPrevious href="#prev" />
            </PaginationItem>
            <PaginationItem>
              <PaginationLink href="#1" isActive>
                1
              </PaginationLink>
            </PaginationItem>
            <PaginationItem>
              <PaginationLink href="#2">2</PaginationLink>
            </PaginationItem>
            <PaginationItem>
              <PaginationNext href="#next" />
            </PaginationItem>
          </PaginationContent>
        </Pagination>

        <div className="text-xs flex items-center justify-between">
          <span className="text-muted-foreground">Command Palette</span>
          <KbdGroup>
            <Kbd>Ctrl</Kbd>
            <Kbd>K</Kbd>
          </KbdGroup>
        </div>

        <div className="gap-3 flex items-center">
          <Spinner size="s" />
          <div className="gap-1.5 flex flex-1 flex-col">
            <Skeleton className="h-3 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

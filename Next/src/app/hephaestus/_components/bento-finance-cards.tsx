"use client"

import * as React from "react"
import {
  Avatar,
  AvatarBadge,
  AvatarFallback,
  AvatarGroup,
  AvatarGroupCount,
  Badge,
  Button,
  ButtonGroup,
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Checkbox,
  CopyButton,
  Field,
  FieldLabel,
  Form,
  FormErrorSummary,
  FormFieldError,
  Input,
  NativeSelect,
  NativeSelectOption,
  PasswordInput,
  PasswordStrength,
  Progress,
  ProgressIndicator,
  ProgressLabel,
  ProgressRing,
  ProgressTrack,
  ProgressValue,
  RadioGroup,
  RadioGroupItem,
  Slider,
  Switch,
  Textarea,
  Toggle,
} from "@NamelessLiberty/hephaestus"

export function SwatchesCard() {
  const swatches = [
    { name: "bg", cls: "bg-background" },
    { name: "fg", cls: "bg-foreground" },
    { name: "surface", cls: "bg-surface" },
    { name: "primary", cls: "bg-primary" },
    { name: "secondary", cls: "bg-secondary" },
    { name: "accent", cls: "bg-accent" },
    { name: "positive", cls: "bg-positive" },
    { name: "warning", cls: "bg-warning" },
    { name: "negative", cls: "bg-negative" },
    { name: "blue", cls: "bg-blue" },
    { name: "purple", cls: "bg-purple" },
    { name: "border", cls: "bg-border" },
  ]
  return (
    <Card className="break-inside-avoid">
      <CardHeader>
        <CardTitle>Design Tokens</CardTitle>
        <CardDescription>Live semantic palette & optical typography.</CardDescription>
      </CardHeader>
      <CardContent className="gap-3 flex flex-col">
        <div className="gap-2 grid grid-cols-4">
          {swatches.map((s) => (
            <div key={s.name} className="gap-1 flex flex-col items-center">
              <div className={`h-8 w-full rounded-(--radius-sm) border border-border-subtle ${s.cls}`} />
              <span className="text-[10px] text-muted-foreground">{s.name}</span>
            </div>
          ))}
        </div>
        <div className="p-3 rounded-(--radius-sm) border border-border-subtle bg-muted">
          <p className="text-lg font-semibold leading-tight font-heading tracking-[-0.02em]">Designing with rhythm & hierarchy.</p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Optical sizing, size-specific tracking, tabular numerals, and Dynamic Type via rem.</p>
        </div>
      </CardContent>
    </Card>
  )
}

export function ControlsMatrixCard() {
  return (
    <Card className="break-inside-avoid">
      <CardHeader>
        <CardTitle>Buttons, Badges & Avatars</CardTitle>
        <CardDescription>Pre-styled semantic variants with pointer-down feedback.</CardDescription>
      </CardHeader>
      <CardContent className="gap-3 flex flex-col">
        <div className="gap-2 flex flex-wrap">
          <Button size="s" variant="primary">
            Primary
          </Button>
          <Button size="s" variant="secondary">
            Secondary
          </Button>
          <Button size="s" variant="outline">
            Outline
          </Button>
          <Button size="s" variant="ghost">
            Ghost
          </Button>
          <Button size="s" variant="destructive">
            Delete
          </Button>
          <Button size="s" variant="outline" effect="frost">
            Frost
          </Button>
        </div>
        <div className="gap-2 flex flex-wrap items-center">
          <ButtonGroup>
            <Button size="xs" variant="outline">
              Day
            </Button>
            <Button size="xs" variant="outline">
              Week
            </Button>
            <Button size="xs" variant="outline">
              Month
            </Button>
          </ButtonGroup>
          <Toggle size="s" variant="outline" defaultPressed>
            Bold
          </Toggle>
          <CopyButton value="bun add @NamelessLiberty/hephaestus" />
        </div>
        <div className="gap-1.5 flex flex-wrap">
          <Badge variant="primary">Primary</Badge>
          <Badge variant="secondary">Secondary</Badge>
          <Badge variant="positive">Success</Badge>
          <Badge variant="warning">Warning</Badge>
          <Badge variant="destructive">Error</Badge>
          <Badge variant="info">Info</Badge>
          <Badge variant="outline">Outline</Badge>
        </div>
        <div className="pt-1 flex items-center justify-between">
          <AvatarGroup>
            <Avatar size="m">
              <AvatarFallback>AL</AvatarFallback>
              <AvatarBadge status="online" aria-label="Online" />
            </Avatar>
            <Avatar size="m">
              <AvatarFallback>GH</AvatarFallback>
              <AvatarBadge status="away" aria-label="Away" />
            </Avatar>
            <Avatar size="m">
              <AvatarFallback>AT</AvatarFallback>
              <AvatarBadge status="busy" aria-label="Busy" />
            </Avatar>
            <AvatarGroupCount>+12</AvatarGroupCount>
          </AvatarGroup>
          <span className="text-xs text-muted-foreground tabular-nums">15 online</span>
        </div>
      </CardContent>
    </Card>
  )
}

export function AccountAccessCard() {
  const [pw, setPw] = React.useState("")
  const [saved, setSaved] = React.useState(false)
  return (
    <Card className="break-inside-avoid">
      <CardHeader>
        <CardTitle>Account Access</CardTitle>
        <CardDescription>Built-in validation, summary alert & focus-first-invalid.</CardDescription>
      </CardHeader>
      <CardContent>
        <Form
          onValidSubmit={() => setSaved(true)}
          validators={{
            email: (v) => (!String(v ?? "").includes("@") ? "Enter a valid email address" : null),
          }}
        >
          <FormErrorSummary />
          <Field>
            <FieldLabel htmlFor="pg-email">Email Address</FieldLabel>
            <Input id="pg-email" name="email" type="email" required placeholder="artist@studio.inc" />
            <FormFieldError name="email" />
          </Field>
          <Field>
            <FieldLabel htmlFor="pg-pw">Current Password</FieldLabel>
            <PasswordInput id="pg-pw" name="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Enter password" />
            <PasswordStrength
              score={Math.min(5, pw.length === 0 ? 0 : Math.ceil(pw.length / 2))}
              strengthLabel={pw.length === 0 ? "Empty" : pw.length < 6 ? "Weak" : pw.length < 10 ? "Good" : "Strong"}
              rules={[
                { key: "len", label: "At least 8 characters", passed: pw.length >= 8 },
                { key: "num", label: "Contains a number", passed: /\d/.test(pw) },
                { key: "sym", label: "Contains a symbol", passed: /[^A-Za-z0-9]/.test(pw) },
              ]}
            />
          </Field>
          <Button type="submit" variant="primary" fullWidth>
            Update Security
          </Button>
          {saved ? (
            <p role="status" className="text-xs font-medium text-positive">
              Security settings verified.
            </p>
          ) : null}
        </Form>
      </CardContent>
    </Card>
  )
}

export function PayoutThresholdCard() {
  const [threshold, setThreshold] = React.useState(2500)
  return (
    <Card className="break-inside-avoid">
      <CardHeader>
        <CardTitle>Payout Threshold</CardTitle>
        <CardDescription>Minimum balance required before automatic transfer.</CardDescription>
        <CardAction>
          <Badge variant="positive">Active</Badge>
        </CardAction>
      </CardHeader>
      <CardContent className="gap-3 flex flex-col">
        <Field>
          <FieldLabel htmlFor="pg-currency">Preferred Currency</FieldLabel>
          <NativeSelect id="pg-currency" defaultValue="usd" className="w-full">
            <NativeSelectOption value="usd">USD — United States Dollar</NativeSelectOption>
            <NativeSelectOption value="eur">EUR — Euro</NativeSelectOption>
            <NativeSelectOption value="jpy">JPY — Japanese Yen</NativeSelectOption>
          </NativeSelect>
        </Field>
        <div className="text-xs flex items-center justify-between">
          <span className="text-muted-foreground">Minimum Payout</span>
          <span className="font-semibold tabular-nums">${threshold.toLocaleString()}</span>
        </div>
        <Slider aria-label="Minimum payout amount" min={50} max={10000} step={50} value={threshold} onValueChange={(v) => setThreshold(Array.isArray(v) ? (v[0] ?? 2500) : v)} />
        <Textarea aria-label="Payout notes" placeholder="Add notes for this payout configuration..." rows={2} />
      </CardContent>
      <CardFooter>
        <Button size="s" fullWidth>
          Save Threshold
        </Button>
      </CardFooter>
    </Card>
  )
}

export function SavingsProgressCard() {
  return (
    <Card className="break-inside-avoid">
      <CardHeader>
        <CardTitle>Savings Targets</CardTitle>
        <CardDescription>Active milestones for 2026.</CardDescription>
        <CardAction>
          <Badge variant="outline">On Track</Badge>
        </CardAction>
      </CardHeader>
      <CardContent className="gap-4 flex flex-col">
        <div className="gap-4 flex items-center">
          <ProgressRing value={80} size="l" label="80%" />
          <div className="min-w-0 flex-1">
            <p className="text-2xl font-semibold tracking-[-0.02em] tabular-nums">$24,000</p>
            <p className="text-xs text-muted-foreground">80% of $30,000 goal</p>
          </div>
        </div>
        <Progress value={65}>
          <div className="text-xs flex w-full items-center justify-between">
            <ProgressLabel>Retirement</ProgressLabel>
            <ProgressValue />
          </div>
        </Progress>
        <Progress value={32}>
          <div className="text-xs flex w-full items-center justify-between">
            <ProgressLabel>Real Estate</ProgressLabel>
            <ProgressValue />
          </div>
        </Progress>
      </CardContent>
    </Card>
  )
}

export function PreferencesCard() {
  return (
    <Card className="break-inside-avoid">
      <CardHeader>
        <CardTitle>Notifications & Preferences</CardTitle>
        <CardDescription>Control delivery channels and privacy options.</CardDescription>
      </CardHeader>
      <CardContent className="gap-3 flex flex-col">
        <label className="gap-3 text-sm flex items-center justify-between">
          <span>Public Statistics</span>
          <Switch defaultChecked aria-label="Public statistics" />
        </label>
        <label className="gap-3 text-sm flex items-center justify-between">
          <span>Email Reports</span>
          <Switch aria-label="Email reports" />
        </label>
        <div className="gap-2 pt-2 flex flex-col border-t border-border-subtle">
          <label className="gap-2 text-xs flex items-center">
            <Checkbox defaultChecked aria-label="Transaction alerts" /> Transaction alerts
          </label>
          <label className="gap-2 text-xs flex items-center">
            <Checkbox indeterminate aria-label="Security digests" /> Security digests (partial)
          </label>
        </div>
        <RadioGroup orientation="horizontal" defaultValue="instant" aria-label="Alert cadence" className="pt-1">
          <RadioGroupItem value="instant">Instant</RadioGroupItem>
          <RadioGroupItem value="daily">Daily</RadioGroupItem>
          <RadioGroupItem value="weekly">Weekly</RadioGroupItem>
        </RadioGroup>
      </CardContent>
    </Card>
  )
}

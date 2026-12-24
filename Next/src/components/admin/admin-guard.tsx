"use client"

import * as React from "react"
import { useEleuthia } from "@NamelessLiberty/eleuthia-lib/react"
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  IconShieldLock,
  IconShieldX,
  Spinner,
} from "@NamelessLiberty/hephaestus"

export function AdminGuard({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading, hasRole } = useEleuthia()

  if (isLoading) {
    return (
      <main
        className="flex min-h-[60vh] flex-1 items-center justify-center p-6"
        role="status"
        aria-busy="true"
        aria-label="Checking administrator permissions"
      >
        <Spinner />
      </main>
    )
  }

  if (!isAuthenticated) {
    return (
      <main className="flex min-h-[60vh] flex-1 items-center justify-center p-6">
        <Card effect="frost" className="w-full max-w-md text-center">
          <CardHeader className="items-center">
            <div className="mb-2 flex size-11 items-center justify-center rounded-(--radius-md) bg-(--surface-well) text-foreground">
              <IconShieldLock className="size-5" aria-hidden="true" />
            </div>
            <CardTitle>Sign in required</CardTitle>
            <CardDescription>Sign in with an administrator account to access this page.</CardDescription>
          </CardHeader>
          <CardContent className="flex justify-center">
            <Button href="/login" variant="primary">
              Go to sign in
            </Button>
          </CardContent>
        </Card>
      </main>
    )
  }

  if (!hasRole("admin")) {
    return (
      <main className="flex min-h-[60vh] flex-1 items-center justify-center p-6">
        <Card effect="frost" className="w-full max-w-md text-center">
          <CardHeader className="items-center">
            <div className="mb-2 flex size-11 items-center justify-center rounded-(--radius-md) bg-[color-mix(in_srgb,var(--destructive)_16%,transparent)] text-destructive">
              <IconShieldX className="size-5" aria-hidden="true" />
            </div>
            <CardTitle>Admin access required</CardTitle>
            <CardDescription>
              This area is restricted to users with the global{" "}
              <code className="rounded-(--radius-xs) bg-(--surface-well) px-1.5 py-0.5 text-xs text-foreground">
                admin
              </code>{" "}
              role.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex justify-center">
            <Button href="/" variant="outline">
              Back to home
            </Button>
          </CardContent>
        </Card>
      </main>
    )
  }

  return <>{children}</>
}

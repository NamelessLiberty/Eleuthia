import { Suspense } from "react"
import type { Metadata } from "next"
import { LoginForm } from "../../components/auth"

export const metadata: Metadata = {
  title: "Sign in",
}

function getSingleParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value
}

async function LoginContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const params = await searchParams
  const redirectTo = getSingleParam(params.redirect)
  return <LoginForm redirectTo={redirectTo} />
}

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  return (
    <main className="flex min-h-svh flex-1 items-center justify-center p-4">
      <Suspense fallback={<LoginForm />}>
        <LoginContent searchParams={searchParams} />
      </Suspense>
    </main>
  )
}

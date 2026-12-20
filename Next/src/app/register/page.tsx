import { Suspense } from "react"
import type { Metadata } from "next"
import { RegisterForm } from "../../components/auth"

export const metadata: Metadata = {
  title: "Create account",
}

function getSingleParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value
}

async function RegisterContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const params = await searchParams
  const redirectTo = getSingleParam(params.redirect)
  return <RegisterForm redirectTo={redirectTo} />
}

export default function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  return (
    <main className="flex min-h-svh flex-1 items-center justify-center p-4">
      <Suspense fallback={<RegisterForm />}>
        <RegisterContent searchParams={searchParams} />
      </Suspense>
    </main>
  )
}

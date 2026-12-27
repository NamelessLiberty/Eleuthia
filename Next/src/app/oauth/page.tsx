import { Suspense } from "react"
import type { Metadata } from "next"
import { OAuthConsent } from "../../components/auth"

export const metadata: Metadata = {
  title: "Authorize",
}

function getSingleParam(value: string | string[] | undefined): string {
  const val = Array.isArray(value) ? value[0] : value
  return val ?? ""
}

async function OAuthContent({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams

  return (
    <OAuthConsent
      requestId={getSingleParam(params.request_id) || undefined}
      clientId={getSingleParam(params.client_id)}
      redirectUri={getSingleParam(params.redirect_uri)}
      responseType={getSingleParam(params.response_type) || "code"}
      state={getSingleParam(params.state) || undefined}
      codeChallenge={getSingleParam(params.code_challenge) || undefined}
      codeChallengeMethod={getSingleParam(params.code_challenge_method) || undefined}
      nonce={getSingleParam(params.nonce) || undefined}
    />
  )
}

export default function OAuthPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <main className="p-4 flex min-h-svh flex-1 items-center justify-center">
      <Suspense>
        <OAuthContent searchParams={searchParams} />
      </Suspense>
    </main>
  )
}

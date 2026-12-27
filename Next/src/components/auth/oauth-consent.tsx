"use client"

import * as React from "react"
import { Alert, AlertBody, Button, Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle, Spinner, cn } from "@NamelessLiberty/hephaestus"
import { createEleuthiaTreaty, extractTreatyErrorMessage } from "@NamelessLiberty/eleuthia-lib/react"
import { DEFAULT_API_BASE_URL, HTTP_UNAUTHORIZED } from "../../constants"
import { LoginForm } from "./login-form"

export interface OAuthConsentProps {
  requestId?: string
  clientId?: string
  redirectUri?: string
  responseType?: string
  state?: string
  codeChallenge?: string
  codeChallengeMethod?: string
  nonce?: string
  apiBaseUrl?: string
  onAuthorized?: (redirectTo: string) => void
  onDenied?: (redirectTo: string) => void
  className?: string
}

export function OAuthConsent({
  requestId,
  clientId,
  redirectUri,
  responseType = "code",
  state,
  codeChallenge,
  codeChallengeMethod,
  nonce,
  apiBaseUrl = DEFAULT_API_BASE_URL,
  onAuthorized,
  onDenied,
  className,
}: OAuthConsentProps) {
  const api = React.useMemo(() => createEleuthiaTreaty(apiBaseUrl), [apiBaseUrl])
  const base = apiBaseUrl.replace(/\/$/, "")
  const [statusState, setStatusState] = React.useState<"loading" | "login" | "consent" | "error">("loading")
  const [clientName, setClientName] = React.useState<string>("")
  const [resolvedRedirectUri, setResolvedRedirectUri] = React.useState<string>(redirectUri ?? "")
  const [scopes, setScopes] = React.useState<string[]>([])
  const [error, setError] = React.useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = React.useState(false)

  const checkAuthorization = React.useCallback(async () => {
    if (!requestId) {
      if (clientId && redirectUri) {
        const qs = new URLSearchParams({
          client_id: clientId,
          redirect_uri: redirectUri,
          response_type: responseType,
        })
        if (state) qs.set("state", state)
        if (codeChallenge) qs.set("code_challenge", codeChallenge)
        if (codeChallengeMethod) qs.set("code_challenge_method", codeChallengeMethod)
        if (nonce) qs.set("nonce", nonce)
        window.location.assign(`${base}/oauth/authorize?${qs.toString()}`)
        return
      }
      setError("Missing required OAuth authorization request_id")
      setStatusState("error")
      return
    }

    setStatusState("loading")
    setError(null)

    try {
      const { data, error: treatyError } = await api.oauth.authorize.details.get({
        query: { request_id: requestId },
      })
      if (treatyError) {
        if (treatyError.status === HTTP_UNAUTHORIZED) {
          setStatusState("login")
          return
        }
        setError(extractTreatyErrorMessage(treatyError, "Invalid or expired authorization request"))
        setStatusState("error")
        return
      }
      if (!data) {
        setError("Authorization request not found")
        setStatusState("error")
        return
      }
      setClientName(data.clientName)
      setResolvedRedirectUri(data.redirectUri)
      setScopes(data.scopes ?? [])
      setStatusState("consent")
    } catch {
      setError("Network error while checking authorization")
      setStatusState("error")
    }
  }, [api, base, clientId, codeChallenge, codeChallengeMethod, nonce, redirectUri, requestId, responseType, state])

  React.useEffect(() => {
    void checkAuthorization()
  }, [checkAuthorization])

  async function handleDecision(approve: boolean) {
    if (!requestId) return
    setIsSubmitting(true)
    setError(null)
    try {
      const { data, error: treatyError } = await api.oauth.authorize.decision.post({
        requestId,
        approve,
      })
      if (treatyError || !data?.redirectTo) {
        setError(extractTreatyErrorMessage(treatyError, "Failed to complete authorization"))
        return
      }
      if (approve) {
        if (onAuthorized) {
          onAuthorized(data.redirectTo)
        } else {
          window.location.assign(data.redirectTo)
        }
      } else if (onDenied) {
        onDenied(data.redirectTo)
      } else {
        window.location.assign(data.redirectTo)
      }
    } catch {
      setError("Network error while submitting decision")
    } finally {
      setIsSubmitting(false)
    }
  }

  if (statusState === "login") {
    return (
      <LoginForm
        apiBaseUrl={apiBaseUrl}
        title="Sign in to authorize"
        description="Sign in to continue to the requesting application"
        onSuccess={() => {
          void checkAuthorization()
        }}
        className={className}
      />
    )
  }

  return (
    <Card className={cn("max-w-md w-full", className)}>
      <CardHeader>
        <CardTitle>{statusState === "consent" ? `Authorize ${clientName}` : "Authorization"}</CardTitle>
        <CardDescription>{statusState === "consent" ? `${clientName} is requesting access to your Eleuthia account.` : "Processing authorization request"}</CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {statusState === "loading" ? (
          <div className="py-6 flex items-center justify-center">
            <Spinner />
          </div>
        ) : null}

        {error ? (
          <Alert priority="high">
            <AlertBody>{error}</AlertBody>
          </Alert>
        ) : null}

        {statusState === "consent" ? (
          <div className="space-y-2 text-sm text-muted-foreground">
            {scopes.length > 0 ? <p>Requested scopes: {scopes.join(", ")}</p> : null}
            <p>
              You will be redirected to <span className="font-mono">{resolvedRedirectUri}</span>.
            </p>
          </div>
        ) : null}
      </CardContent>

      {statusState === "consent" ? (
        <CardFooter className="gap-2 justify-end">
          <Button type="button" disabled={isSubmitting} onClick={() => void handleDecision(false)}>
            Deny
          </Button>
          <Button type="button" disabled={isSubmitting} onClick={() => void handleDecision(true)}>
            {isSubmitting ? <Spinner /> : null}
            Authorize
          </Button>
        </CardFooter>
      ) : null}
    </Card>
  )
}

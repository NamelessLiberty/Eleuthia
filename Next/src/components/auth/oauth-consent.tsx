"use client"

import * as React from "react"
import {
  Alert,
  AlertBody,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Spinner,
  cn,
} from "@NamelessLiberty/hephaestus"
import { createEleuthiaTreaty } from "@NamelessLiberty/eleuthia-lib/react"
import { DEFAULT_API_BASE_URL, HTTP_UNAUTHORIZED } from "../../constants"
import { LoginForm } from "./login-form"

export interface OAuthConsentProps {
  clientId: string
  redirectUri: string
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

interface AuthorizeGetResponse {
  consentRequired?: boolean
  client?: { clientId: string; name: string }
  redirectTo?: string
  error?: string
}

interface AuthorizePostResponse {
  approved?: boolean
  redirectTo?: string
  error?: string
}

export function OAuthConsent({
  clientId,
  redirectUri,
  responseType: _responseType = "code",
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
  const [statusState, setStatusState] = React.useState<"loading" | "login" | "consent" | "error">("loading")
  const [clientName, setClientName] = React.useState<string>("")
  const [error, setError] = React.useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = React.useState(false)

  const checkAuthorization = React.useCallback(async () => {
    if (!clientId || !redirectUri) {
      setError("Missing required OAuth parameters (client_id and redirect_uri)")
      setStatusState("error")
      return
    }

    setStatusState("loading")
    setError(null)

    try {
      const { data, error: treatyError } = await api.eleuthia.oauth.authorize.get({
        query: {
          client_id: clientId,
          redirect_uri: redirectUri,
          response_type: "code",
          ...(state ? { state } : {}),
          ...(codeChallenge ? { code_challenge: codeChallenge } : {}),
          ...(codeChallengeMethod === "S256" || codeChallengeMethod === "plain" ? { code_challenge_method: codeChallengeMethod } : {}),
          ...(nonce ? { nonce } : {}),
        },
      })
      if (treatyError) {
        if (treatyError.status === HTTP_UNAUTHORIZED) {
          setStatusState("login")
          return
        }
        const errBody = treatyError.value as { error?: string } | null
        setError(errBody?.error ?? "Invalid authorization request")
        setStatusState("error")
        return
      }
      const body = data as AuthorizeGetResponse | null
      if (body?.consentRequired && body.client) {
        setClientName(body.client.name)
        setStatusState("consent")
        return
      }
      if (body?.redirectTo) {
        if (onAuthorized) {
          onAuthorized(body.redirectTo)
        } else {
          window.location.assign(body.redirectTo)
        }
      }
    } catch {
      setError("Network error while checking authorization")
      setStatusState("error")
    }
  }, [api, clientId, codeChallenge, codeChallengeMethod, nonce, onAuthorized, redirectUri, state])

  React.useEffect(() => {
    void checkAuthorization()
  }, [checkAuthorization])

  async function handleDecision(approved: boolean) {
    setIsSubmitting(true)
    setError(null)
    try {
      const { data, error: treatyError } = await api.eleuthia.oauth.authorize.post({
        client_id: clientId,
        redirect_uri: redirectUri,
        state,
        code_challenge: codeChallenge,
        code_challenge_method: codeChallengeMethod === "S256" || codeChallengeMethod === "plain" ? codeChallengeMethod : undefined,
        nonce,
        approved,
      })
      const body = data as AuthorizePostResponse | null
      if (treatyError || !body?.redirectTo) {
        const errBody = treatyError?.value as { error?: string } | null
        setError(errBody?.error ?? "Failed to complete authorization")
        return
      }
      if (approved) {
        if (onAuthorized) {
          onAuthorized(body.redirectTo)
        } else {
          window.location.assign(body.redirectTo)
        }
      } else if (onDenied) {
        onDenied(body.redirectTo)
      } else {
        window.location.assign(body.redirectTo)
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
    <Card className={cn("w-full max-w-md", className)}>
      <CardHeader>
        <CardTitle>{statusState === "consent" ? `Authorize ${clientName}` : "Authorization"}</CardTitle>
        <CardDescription>
          {statusState === "consent"
            ? `${clientName} is requesting access to your Eleuthia account.`
            : "Processing authorization request"}
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {statusState === "loading" ? (
          <div className="flex items-center justify-center py-6">
            <Spinner />
          </div>
        ) : null}

        {error ? (
          <Alert priority="high">
            <AlertBody>{error}</AlertBody>
          </Alert>
        ) : null}

        {statusState === "consent" ? (
          <p className="text-sm text-muted-foreground">
            You will be redirected to <span className="font-mono">{redirectUri}</span>.
          </p>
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

import { Elysia } from "elysia"
import { OIDC_SIGNING_ALGORITHM } from "../../constants"
import { env } from "../../env/env"
import { getJwks } from "../../utils/oidc"

function buildDiscoveryMetadata() {
  const issuer = env.OIDC_ISSUER.replace(/\/$/, "")
  return {
    issuer,
    authorization_endpoint: `${issuer}/eleuthia/oauth/authorize`,
    token_endpoint: `${issuer}/eleuthia/oauth/token`,
    userinfo_endpoint: `${issuer}/eleuthia/oauth/userinfo`,
    revocation_endpoint: `${issuer}/eleuthia/oauth/revoke`,
    jwks_uri: `${issuer}/.well-known/jwks.json`,
    response_types_supported: ["code"],
    subject_types_supported: ["public"],
    id_token_signing_alg_values_supported: [OIDC_SIGNING_ALGORITHM],
    token_endpoint_auth_methods_supported: ["client_secret_post", "client_secret_basic", "none"],
    code_challenge_methods_supported: ["S256", "plain"],
    grant_types_supported: ["authorization_code", "refresh_token"],
  }
}

export const wellKnownRoutes = new Elysia({ name: "eleuthia-well-known-routes", prefix: "/.well-known" })
  .get(
    "/openid-configuration",
    {
      detail: { summary: "OpenID Connect Discovery Metadata", tags: ["OIDC"] },
    },
    () => buildDiscoveryMetadata()
  )
  .get(
    "/oauth-authorization-server",
    {
      detail: { summary: "OAuth 2.0 Authorization Server Metadata", tags: ["OIDC"] },
    },
    () => buildDiscoveryMetadata()
  )
  .get(
    "/jwks.json",
    {
      detail: { summary: "JSON Web Key Set (ML-DSA-65)", tags: ["OIDC"] },
    },
    () => getJwks()
  )

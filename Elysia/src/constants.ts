export const TOKEN_PREFIX_SESSION = "eleuthia_ses_"
export const TOKEN_PREFIX_REFRESH = "eleuthia_rt_"
export const TOKEN_PREFIX_API_KEY = "eleuthia_key_"
export const TOKEN_PREFIX_OAUTH_ACCESS = "eleuthia_oat_"
export const TOKEN_PREFIX_OAUTH_REFRESH = "eleuthia_ort_"
export const TOKEN_PREFIX_OAUTH_CODE = "eleuthia_oc_"

export const TOKEN_RANDOM_BYTES = 32
export const API_KEY_PREFIX_LENGTH = 16
export const CLIENT_ID_BYTES = 16
export const CLIENT_SECRET_BYTES = 32
export const QUICK_CONNECT_CODE_BYTES = 4
export const QUICK_CONNECT_SECRET_BYTES = 24
export const BACKUP_CODE_COUNT = 10
export const BACKUP_CODE_BYTES = 5
export const EMAIL_MFA_CODE_LENGTH = 6
export const EMAIL_MFA_MODULUS = 1_000_000

export const AES_KEY_HEX_LENGTH = 64
export const AES_IV_BYTES = 12
export const AES_AUTH_TAG_BYTES = 16
export const AES_ALGORITHM = "aes-256-gcm"

export const TOTP_DIGITS = 6
export const TOTP_PERIOD_SECONDS = 30
export const TOTP_WINDOW = 1
export const TOTP_SECRET_BYTES = 20
export const TOTP_ISSUER = "Eleuthia"
export const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
export const BASE32_BITS_PER_CHAR = 5
export const BYTE_BITS = 8
export const BYTE_MASK = 0xff
export const BASE32_MASK = 0x1f
export const TOTP_TRUNCATE_MASK = 0x7f
export const TOTP_MODULUS = 1_000_000

export const MS_PER_SECOND = 1000
export const SECONDS_PER_MINUTE = 60
export const SECONDS_PER_HOUR = 3600
export const SECONDS_PER_DAY = 86_400

export const DEFAULT_SESSION_TTL_SECONDS = 3600
export const DEFAULT_REFRESH_TTL_SECONDS = 34_560_000
export const OAUTH_CODE_TTL_SECONDS = 300
export const OAUTH_ACCESS_TTL_SECONDS = 3600
export const OAUTH_REFRESH_TTL_SECONDS = 2_592_000
export const QUICK_CONNECT_TTL_SECONDS = 300
export const EMAIL_MFA_TTL_SECONDS = 600
export const PASSKEY_CHALLENGE_TTL_SECONDS = 300
export const EXTERNAL_OAUTH_STATE_TTL_SECONDS = 600
export const SESSION_CACHE_TTL_SECONDS = 300

export const CACHE_PREFIX_SESSION = "eleuthia:ses:"
export const CACHE_PREFIX_API_KEY = "eleuthia:key:"
export const CACHE_PREFIX_OAUTH_TOKEN = "eleuthia:oat:"
export const CACHE_PREFIX_PASSKEY_CHALLENGE = "eleuthia:pk:"
export const CACHE_PREFIX_EXTERNAL_STATE = "eleuthia:ext:"
export const CACHE_PREFIX_USER_ROLES = "eleuthia:roles:user:"
export const CACHE_PREFIX_APP = "eleuthia:apps:item:"
export const CACHE_KEY_APP_IDS = "eleuthia:apps:ids"
export const USER_ROLES_CACHE_TTL_SECONDS = 300
export const APP_DISCOVERY_TTL_SECONDS = 90
export const APP_HEARTBEAT_INTERVAL_MS = 30_000

export const PERMISSION_MANAGE_ROLES = "eleuthia.roles.manage"

export const COOKIE_ACCESS_TOKEN = "eleuthia_session"
export const COOKIE_REFRESH_TOKEN = "eleuthia_refresh"
export const HEADER_SERVICE_SECRET = "x-service-secret"
export const HEADER_API_KEY = "x-api-key"
export const HEADER_API_KEY_ALT = "apikey"
export const HEADER_AUTHORIZATION = "authorization"
export const BEARER_PREFIX = "Bearer "
export const BASIC_PREFIX = "Basic "

export const HTTP_OK = 200
export const HTTP_CREATED = 201
export const HTTP_BAD_REQUEST = 400
export const HTTP_UNAUTHORIZED = 401
export const HTTP_FORBIDDEN = 403
export const HTTP_NOT_FOUND = 404
export const HTTP_CONFLICT = 409
export const HTTP_TOO_MANY_REQUESTS = 429
export const HTTP_UNPROCESSABLE_ENTITY = 422
export const HTTP_INTERNAL_SERVER_ERROR = 500
export const HTTP_BAD_GATEWAY = 502

export const PASSWORD_MIN_LENGTH = 12
export const PASSWORD_MIN_NUMBERS = 2
export const USERNAME_MIN_LENGTH = 3
export const USERNAME_MAX_LENGTH = 64

export const REGISTER_RATE_LIMIT = {
  limit: 1,
  windowMs: MS_PER_SECOND * SECONDS_PER_MINUTE,
  keyPrefix: "register",
} as const

export const LOGIN_RATE_LIMIT = {
  limit: 5,
  windowMs: MS_PER_SECOND * SECONDS_PER_MINUTE,
  keyPrefix: "login",
} as const

export const OIDC_SIGNING_ALGORITHM = "ML-DSA-65"
export const OIDC_KEY_TYPE = "AKP"
export const OIDC_KEY_USE = "sig"
export const OIDC_KEY_ID = "eleuthia-mldsa65-1"
export const OIDC_ID_TOKEN_TTL_SECONDS = 3600

export const HEX_RADIX = 16
export const DECIMAL_RADIX = 10
export const BIT_SHIFT_24 = 24
export const BIT_SHIFT_16 = 16
export const BIT_SHIFT_8 = 8
export const BYTE_NIBBLE_MASK = 0x0f
export const TOTP_COUNTER_BYTES = 8
export const TOTP_OFFSET_MASK = 0x0f
export const THREE_PARTS = 3
export const FOUR_PARTS = 4
export const SHORT_ID_SUFFIX_LENGTH = 6
export const MIN_RADIX_PART = 2

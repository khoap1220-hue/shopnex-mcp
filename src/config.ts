export interface ShopNexConfig {
  /** Normalized `/api/v1` base URL without a trailing slash, e.g. `https://shop.example.com/api/v1` */
  apiBaseUrl: string
  /** Raw bearer token (`sk_...` or OAuth access token) without a leading `Bearer ` prefix */
  apiKey: string
  /** When true, write tools are omitted from `tools/list` and rejected by `tools/call` */
  readOnly: boolean
  /** Per-request HTTP timeout in milliseconds */
  timeoutMs: number
}

const TRUTHY_FLAGS = new Set(['1', 'true', 'yes', 'on'])

export function redactToken(rawToken: string): string {
  const trimmed = rawToken.trim()
  if (trimmed.length <= 10) return '[REDACTED]'
  return `${trimmed.slice(0, 7)}...[REDACTED]`
}

/**
 * Normalizes a user-supplied `SHOPNEX_URL` into the exact `/api/v1` REST base URL.
 * Accepts `https://shop.example.com`, `https://shop.example.com/`, `https://shop.example.com/api`,
 * or `https://shop.example.com/api/v1`.
 */
export function normalizeApiBaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim()
  if (!trimmed) {
    throw new Error('SHOPNEX_URL is required (for example: https://shop.example.com or http://localhost:3000)')
  }

  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    throw new Error(`Invalid SHOPNEX_URL "${trimmed}": must be a valid http:// or https:// URL`)
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Invalid SHOPNEX_URL protocol "${parsed.protocol}": only http: and https: are supported`)
  }

  if (parsed.username || parsed.password) {
    throw new Error('SHOPNEX_URL must not embed credentials; pass your token via SHOPNEX_API_KEY instead')
  }

  const cleanPath = parsed.pathname.replace(/\/+$/, '')
  let apiPath: string
  if (cleanPath.endsWith('/api/v1')) {
    apiPath = cleanPath
  } else if (cleanPath.endsWith('/api')) {
    apiPath = `${cleanPath}/v1`
  } else {
    apiPath = `${cleanPath}/api/v1`
  }

  return `${parsed.origin}${apiPath}`
}

export function normalizeApiKey(rawKey: string): string {
  const stripped = rawKey.trim().replace(/^Bearer\s+/i, '').trim()
  if (!stripped) {
    throw new Error(
      'SHOPNEX_API_KEY is required. Create a scoped sk_... token in ShopNex Admin -> Settings -> API tokens.',
    )
  }
  if (/\s/.test(stripped)) {
    throw new Error('SHOPNEX_API_KEY must not contain whitespace characters')
  }
  return stripped
}

export function parseReadOnlyFlag(rawValue: string | undefined): boolean {
  if (!rawValue) return false
  return TRUTHY_FLAGS.has(rawValue.trim().toLowerCase())
}

export function loadConfigFromEnv(env: NodeJS.ProcessEnv = process.env): ShopNexConfig {
  const apiBaseUrl = normalizeApiBaseUrl(env.SHOPNEX_URL ?? '')
  const apiKey = normalizeApiKey(env.SHOPNEX_API_KEY ?? '')
  const readOnly = parseReadOnlyFlag(env.SHOPNEX_READ_ONLY)

  let timeoutMs = 15_000
  if (env.SHOPNEX_TIMEOUT_MS !== undefined && env.SHOPNEX_TIMEOUT_MS.trim() !== '') {
    const parsedTimeout = Number(env.SHOPNEX_TIMEOUT_MS)
    if (!Number.isInteger(parsedTimeout) || parsedTimeout < 1_000 || parsedTimeout > 120_000) {
      throw new Error('SHOPNEX_TIMEOUT_MS must be an integer between 1000 and 120000')
    }
    timeoutMs = parsedTimeout
  }

  return {
    apiBaseUrl,
    apiKey,
    readOnly,
    timeoutMs,
  }
}

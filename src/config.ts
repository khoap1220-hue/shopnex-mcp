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
const UNEXPANDED_TEMPLATE_REGEX = /^\$\{.*\}$/

export const DEFAULT_SHOPNEX_URL = 'http://127.0.0.1:3000'

export interface LoadShopNexConfigOptions {
  allowMissingApiKey?: boolean
}

export function isUnexpandedTemplate(rawValue: string): boolean {
  const trimmed = rawValue.trim()
  return UNEXPANDED_TEMPLATE_REGEX.test(trimmed) || trimmed.includes('${user_config.')
}

export function sanitizeEnvValue(rawValue: string | undefined): string | undefined {
  if (rawValue === undefined) return undefined
  const trimmed = rawValue.trim()
  if (!trimmed || isUnexpandedTemplate(trimmed)) return undefined
  return trimmed
}

export function redactToken(rawToken: string): string {
  const trimmed = rawToken.trim()
  if (trimmed.length <= 10) return '[REDACTED]'
  return `${trimmed.slice(0, 7)}...[REDACTED]`
}

/**
 * Normalizes a user-supplied `SHOPNEX_URL` into the exact `/api/v1` REST base URL.
 * Accepts `https://shop.example.com`, `https://shop.example.com/`, `https://shop.example.com/api`,
 * or `https://shop.example.com/api/v1`. Defaults cleanly to `http://127.0.0.1:3000/api/v1` when unset
 * or set to an unexpanded `${user_config.*}` placeholder.
 */
export function normalizeApiBaseUrl(rawUrl: string | undefined): string {
  const trimmed = sanitizeEnvValue(rawUrl) ?? DEFAULT_SHOPNEX_URL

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

export function normalizeApiKey(
  rawKey: string | undefined,
  options: { allowMissing?: boolean } = {},
): string {
  const stripped = (rawKey ?? '').trim().replace(/^Bearer\s+/i, '').trim()
  if (!stripped || isUnexpandedTemplate(stripped)) {
    if (options.allowMissing) {
      return ''
    }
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
  const cleaned = sanitizeEnvValue(rawValue)
  if (!cleaned) return false
  return TRUTHY_FLAGS.has(cleaned.toLowerCase())
}

export function loadConfigFromEnv(
  env: NodeJS.ProcessEnv = process.env,
  options: LoadShopNexConfigOptions = {},
): ShopNexConfig {
  const apiBaseUrl = normalizeApiBaseUrl(env.SHOPNEX_URL)
  const apiKey = normalizeApiKey(env.SHOPNEX_API_KEY, {
    allowMissing: options.allowMissingApiKey,
  })
  const readOnly = parseReadOnlyFlag(env.SHOPNEX_READ_ONLY)

  let timeoutMs = 15_000
  const cleanedTimeout = sanitizeEnvValue(env.SHOPNEX_TIMEOUT_MS)
  if (cleanedTimeout !== undefined) {
    const parsedTimeout = Number(cleanedTimeout)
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

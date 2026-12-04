import type { ShopNexConfig } from './config.js'
import type {
  AnalyticsOverview,
  ApiListResponse,
  CustomerRecord,
  FinancialStatus,
  FulfillmentStatus,
  OrderListItem,
  ProductDetail,
  ProductVariant,
  ShopInfo,
} from './types.js'

const SCOPE_HINT_REGEX = /needs the ([a-z_]+) scope/i

export class ShopNexApiError extends Error {
  public readonly status: number
  public readonly code: string
  public readonly requiredScope: string | null

  constructor(options: { status: number; code: string; message: string; requiredScope?: string | null }) {
    super(options.message)
    this.name = 'ShopNexApiError'
    this.status = options.status
    this.code = options.code
    this.requiredScope = options.requiredScope ?? null
  }
}

export interface ListProductsParams {
  limit: number
  offset: number
  search?: string
  customField?: string[]
}

export interface UpdateVariantPatch {
  inventoryQuantity: number
  priceCents?: number
  sku?: string
}

export interface ListOrdersParams {
  limit: number
  offset: number
  customerId?: string
  financialStatus?: FinancialStatus
  fulfillmentStatus?: FulfillmentStatus
  cancelled?: boolean
  search?: string
}

export interface ListCustomersParams {
  limit: number
  offset: number
  search?: string
}

export interface AnalyticsOverviewParams {
  days: number
  timezone: string
}

type FetchLike = typeof globalThis.fetch

export class ShopNexClient {
  private readonly config: ShopNexConfig
  private readonly fetchImpl: FetchLike

  constructor(config: ShopNexConfig, fetchImpl: FetchLike = globalThis.fetch) {
    this.config = config
    this.fetchImpl = fetchImpl
  }

  public assertConfigured(): void {
    if (!this.config.apiKey) {
      throw new ShopNexApiError({
        status: 401,
        code: 'CONFIG_REQUIRED',
        message:
          'Configuration required: set SHOPNEX_API_KEY in your MCP client config (ShopNex Admin -> Settings -> API tokens).',
      })
    }
  }

  public async getShop(): Promise<ShopInfo> {
    return this.request<ShopInfo>('GET', '/admin/shop')
  }

  public async listProducts(params: ListProductsParams): Promise<ApiListResponse<ProductDetail>> {
    const query = new URLSearchParams()
    query.set('limit', String(params.limit))
    query.set('offset', String(params.offset))
    if (params.search) query.set('search', params.search)
    if (params.customField) {
      for (const filter of params.customField) {
        query.append('customField', filter)
      }
    }
    return this.request<ApiListResponse<ProductDetail>>('GET', '/admin/products', { query })
  }

  public async getProduct(productId: string): Promise<ProductDetail> {
    return this.request<ProductDetail>('GET', `/admin/products/${encodeURIComponent(productId)}`)
  }

  public async updateVariant(variantId: string, patch: UpdateVariantPatch): Promise<ProductVariant> {
    return this.request<ProductVariant>('PATCH', `/admin/variants/${encodeURIComponent(variantId)}`, {
      body: patch,
    })
  }

  public async listOrders(params: ListOrdersParams): Promise<ApiListResponse<OrderListItem>> {
    const query = new URLSearchParams()
    query.set('limit', String(params.limit))
    query.set('offset', String(params.offset))
    if (params.customerId) query.set('customerId', params.customerId)
    if (params.financialStatus) query.set('financialStatus', params.financialStatus)
    if (params.fulfillmentStatus) query.set('fulfillmentStatus', params.fulfillmentStatus)
    if (params.cancelled !== undefined) query.set('cancelled', String(params.cancelled))
    if (params.search) query.set('search', params.search)
    return this.request<ApiListResponse<OrderListItem>>('GET', '/admin/orders', { query })
  }

  public async listCustomers(params: ListCustomersParams): Promise<ApiListResponse<CustomerRecord>> {
    const query = new URLSearchParams()
    query.set('limit', String(params.limit))
    query.set('offset', String(params.offset))
    if (params.search) query.set('search', params.search)
    return this.request<ApiListResponse<CustomerRecord>>('GET', '/admin/customers', { query })
  }

  public async getAnalyticsOverview(params: AnalyticsOverviewParams): Promise<AnalyticsOverview> {
    const query = new URLSearchParams()
    query.set('days', String(params.days))
    query.set('timezone', params.timezone)
    return this.request<AnalyticsOverview>('GET', '/admin/analytics/overview', { query })
  }

  private async request<T>(
    method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
    routePath: string,
    options?: { query?: URLSearchParams; body?: unknown },
  ): Promise<T> {
    this.assertConfigured()
    const qs = options?.query?.toString()
    const url = `${this.config.apiBaseUrl}${routePath}${qs ? `?${qs}` : ''}`

    const headers: Record<string, string> = {
      Accept: 'application/json',
      Authorization: `Bearer ${this.config.apiKey}`,
      'User-Agent': 'shopnex-mcp/0.1.1',
    }
    if (options?.body !== undefined) {
      headers['Content-Type'] = 'application/json'
    }

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), this.config.timeoutMs)

    let response: Response
    try {
      response = await this.fetchImpl(url, {
        method,
        headers,
        body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
        signal: controller.signal,
      })
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        throw new ShopNexApiError({
          status: 408,
          code: 'REQUEST_TIMEOUT',
          message: `ShopNex API request timed out after ${this.config.timeoutMs}ms (${method} ${routePath})`,
        })
      }
      const detail = error instanceof Error ? error.message : String(error)
      throw new ShopNexApiError({
        status: 503,
        code: 'NETWORK_ERROR',
        message: `Could not reach ShopNex API at ${this.config.apiBaseUrl}: ${detail}`,
      })
    } finally {
      clearTimeout(timer)
    }

    const rawText = await response.text()
    let parsed: unknown = null
    if (rawText) {
      try {
        parsed = JSON.parse(rawText) as unknown
      } catch {
        parsed = null
      }
    }

    if (!response.ok) {
      throw this.toApiError(response.status, method, routePath, parsed, rawText)
    }

    return parsed as T
  }

  private toApiError(
    status: number,
    method: string,
    routePath: string,
    parsed: unknown,
    rawText: string,
  ): ShopNexApiError {
    const obj = typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>) : null
    const serverMessage =
      (typeof obj?.message === 'string' && obj.message) ||
      (typeof obj?.error === 'string' && obj.error) ||
      rawText.slice(0, 240).trim()

    const dataObj =
      obj && typeof obj.data === 'object' && obj.data !== null ? (obj.data as Record<string, unknown>) : null
    const serverCode =
      (typeof dataObj?.code === 'string' && dataObj.code) ||
      (typeof obj?.code === 'string' && obj.code) ||
      `HTTP_${status}`

    if (status === 401) {
      return new ShopNexApiError({
        status,
        code: 'UNAUTHORIZED',
        message:
          'Authentication failed (HTTP 401): Invalid or revoked ShopNex API token. Create a valid sk_... token in ShopNex Admin -> Settings -> API tokens.',
      })
    }

    if (status === 403) {
      const scopeMatch = serverMessage.match(SCOPE_HINT_REGEX)
      const requiredScope = scopeMatch?.[1] ?? null
      const hint = requiredScope
        ? `Grant the "${requiredScope}" scope (or its write_* superset) in ShopNex Admin -> Settings -> API tokens.`
        : serverMessage || 'Your API token does not have permission for this endpoint.'
      return new ShopNexApiError({
        status,
        code: 'FORBIDDEN',
        requiredScope,
        message: `Permission denied (HTTP 403) on ${method} ${routePath}: ${hint}`,
      })
    }

    if (status === 404) {
      return new ShopNexApiError({
        status,
        code: 'NOT_FOUND',
        message: `Resource not found (HTTP 404) on ${method} ${routePath}${serverMessage ? `: ${serverMessage}` : ''}`,
      })
    }

    return new ShopNexApiError({
      status,
      code: serverCode,
      message: `ShopNex API error (HTTP ${status}) on ${method} ${routePath}${serverMessage ? `: ${serverMessage}` : ''}`,
    })
  }
}

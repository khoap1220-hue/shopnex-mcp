export const PRODUCT_STATUSES = ['draft', 'active', 'archived'] as const
export type ProductStatus = (typeof PRODUCT_STATUSES)[number]

export const FINANCIAL_STATUSES = [
  'pending',
  'authorized',
  'partially_paid',
  'paid',
  'partially_refunded',
  'refunded',
  'voided',
] as const
export type FinancialStatus = (typeof FINANCIAL_STATUSES)[number]

export const FULFILLMENT_STATUSES = ['unfulfilled', 'partially_fulfilled', 'fulfilled'] as const
export type FulfillmentStatus = (typeof FULFILLMENT_STATUSES)[number]

export interface ShopInfo {
  id: string
  name: string
  slug: string
  currency: string
  language: string
  storefrontUrl: string | null
}

export interface ProductVariant {
  id: string
  title: string
  sku: string | null
  priceCents: number
  compareAtPriceCents: number | null
  inventoryQuantity: number
  imageUrl: string | null
  available: boolean
  options?: Record<string, string>
  selectedOptions?: Array<{ name: string; value: string }>
}

export interface ProductOption {
  id: string
  name: string
  values: string[]
}

export interface ProductImage {
  id: string
  url: string
  alt: string | null
}

export interface ProductDetail {
  id: string
  slug: string
  title: string
  status: ProductStatus
  description: string | null
  descriptionHtml: string | null
  vendor: string
  productType: string
  isGiftCard: boolean
  tags: string[]
  priceCents: number
  customFields: Record<string, unknown>
  images: ProductImage[]
  collectionSlugs: string[]
  options: ProductOption[]
  variants: ProductVariant[]
  publications?: unknown[]
  createdAt?: string
  updatedAt?: string
}

export interface OrderListItem {
  id: string
  orderNumber: number
  email: string
  customerId: string | null
  customerName: string | null
  financialStatus: FinancialStatus
  fulfillmentStatus: FulfillmentStatus
  currency: string
  subtotalCents: number
  shippingCents: number
  taxCents: number
  discountCents: number
  totalCents: number
  cancelledAt: string | null
  fulfilledAt: string | null
  createdAt: string
}

export interface CustomerRecord {
  id: string
  email: string
  name: string | null
  phone: string | null
  customFields?: Record<string, unknown>
  createdAt?: string
  updatedAt?: string
}

export interface AnalyticsPeriodTotals {
  salesCents: number
  orders: number
  averageOrderCents: number
  returningCustomerRate: number
}

export interface AnalyticsDailyPoint {
  date: string
  previousDate: string
  salesCents: number
  orders: number
  previousSalesCents: number
  previousOrders: number
}

export interface AnalyticsTopProduct {
  productId: string | null
  title: string
  imageUrl: string | null
  salesCents: number
  units: number
}

export interface AnalyticsOverview {
  current: AnalyticsPeriodTotals
  previous: AnalyticsPeriodTotals
  series: AnalyticsDailyPoint[]
  topProducts: AnalyticsTopProduct[]
  attention: {
    unfulfilled: number
    unpaid: number
  }
}

export interface ApiListResponse<T> {
  items: T[]
  total: number
}

export interface PaginatedEnvelope<T> {
  items: T[]
  total: number
  count: number
  limit: number
  offset: number
  page: number
  hasMore: boolean
  nextOffset: number | null
}

/**
 * Formats integer cents into major currency units using exact integer division
 * (zero IEEE-754 floating-point arithmetic on money).
 */
export function formatMoneyCents(cents: number, currency = 'USD'): string {
  const truncated = Math.trunc(cents)
  const sign = truncated < 0 ? '-' : ''
  const abs = BigInt(Math.abs(truncated))
  const whole = abs / 100n
  const fraction = (abs % 100n).toString().padStart(2, '0')
  return `${sign}${whole.toString()}.${fraction} ${currency.toUpperCase()}`
}

export function buildPaginatedEnvelope<T>(
  items: T[],
  total: number,
  limit: number,
  offset: number,
): PaginatedEnvelope<T> {
  const nextOffset = offset + items.length < total ? offset + limit : null
  return {
    items,
    total,
    count: items.length,
    limit,
    offset,
    page: Math.floor(offset / limit) + 1,
    hasMore: nextOffset !== null,
    nextOffset,
  }
}

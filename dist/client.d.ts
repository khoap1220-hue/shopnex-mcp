import type { ShopNexConfig } from './config.js';
import type { AnalyticsOverview, ApiListResponse, CustomerRecord, FinancialStatus, FulfillmentStatus, OrderListItem, ProductDetail, ProductVariant, ShopInfo } from './types.js';
export declare class ShopNexApiError extends Error {
    readonly status: number;
    readonly code: string;
    readonly requiredScope: string | null;
    constructor(options: {
        status: number;
        code: string;
        message: string;
        requiredScope?: string | null;
    });
}
export interface ListProductsParams {
    limit: number;
    offset: number;
    search?: string;
    customField?: string[];
}
export interface UpdateVariantPatch {
    inventoryQuantity: number;
    priceCents?: number;
    sku?: string;
}
export interface ListOrdersParams {
    limit: number;
    offset: number;
    customerId?: string;
    financialStatus?: FinancialStatus;
    fulfillmentStatus?: FulfillmentStatus;
    cancelled?: boolean;
    search?: string;
}
export interface ListCustomersParams {
    limit: number;
    offset: number;
    search?: string;
}
export interface AnalyticsOverviewParams {
    days: number;
    timezone: string;
}
type FetchLike = typeof globalThis.fetch;
export declare class ShopNexClient {
    private readonly config;
    private readonly fetchImpl;
    constructor(config: ShopNexConfig, fetchImpl?: FetchLike);
    assertConfigured(): void;
    getShop(): Promise<ShopInfo>;
    listProducts(params: ListProductsParams): Promise<ApiListResponse<ProductDetail>>;
    getProduct(productId: string): Promise<ProductDetail>;
    updateVariant(variantId: string, patch: UpdateVariantPatch): Promise<ProductVariant>;
    listOrders(params: ListOrdersParams): Promise<ApiListResponse<OrderListItem>>;
    listCustomers(params: ListCustomersParams): Promise<ApiListResponse<CustomerRecord>>;
    getAnalyticsOverview(params: AnalyticsOverviewParams): Promise<AnalyticsOverview>;
    private request;
    private toApiError;
}
export {};

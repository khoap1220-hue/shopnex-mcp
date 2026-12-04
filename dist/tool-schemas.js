export const SERVER_NAME = 'shopnex-mcp';
export const SERVER_VERSION = '0.1.1';
export const SUPPORTED_PROTOCOL_VERSIONS = [
    '2025-11-25',
    '2025-06-18',
    '2025-03-26',
    '2024-11-05',
    '2024-10-07',
];
export const LATEST_PROTOCOL_VERSION = '2025-11-25';
export const SHOPNEX_FINANCIAL_STATUSES = [
    'pending',
    'authorized',
    'partially_paid',
    'paid',
    'partially_refunded',
    'refunded',
    'voided',
];
export const SHOPNEX_FULFILLMENT_STATUSES = [
    'unfulfilled',
    'partial',
    'fulfilled',
    'restocked',
];
const paginationProperties = {
    limit: {
        type: 'integer',
        minimum: 1,
        maximum: 100,
        default: 20,
        description: 'Number of records per page (1-100, default 20).',
    },
    page: {
        type: 'integer',
        minimum: 1,
        description: '1-based page number. Ignored when offset is explicitly provided.',
    },
    offset: {
        type: 'integer',
        minimum: 0,
        description: '0-based row offset passed directly to the ShopNex Admin API (?limit=&offset=).',
    },
};
export const SHOPNEX_TOOL_SCHEMAS = [
    {
        writeOperation: false,
        tool: {
            name: 'list_products',
            description: 'List products in the ShopNex catalog with pagination (?limit=&offset= or page), optional search query, and customField filters. Requires read_products scope.',
            annotations: {
                title: 'List Products',
                readOnlyHint: true,
                destructiveHint: false,
                idempotentHint: true,
                openWorldHint: true,
            },
            inputSchema: {
                type: 'object',
                additionalProperties: false,
                properties: {
                    ...paginationProperties,
                    search: {
                        type: 'string',
                        minLength: 1,
                        maxLength: 200,
                        description: 'Case-insensitive search across product titles, slugs, descriptions, or SKUs.',
                    },
                    customField: {
                        type: 'array',
                        maxItems: 10,
                        items: { type: 'string', minLength: 1, maxLength: 300 },
                        description: 'Custom field filters formatted as "key:value" (all must match).',
                    },
                },
            },
        },
    },
    {
        writeOperation: false,
        tool: {
            name: 'get_product',
            description: 'Fetch full details of a single ShopNex product by UUID, including options, variant IDs, SKUs, integer priceCents, inventory quantities, images, and collections. Requires read_products scope.',
            annotations: {
                title: 'Get Product Details',
                readOnlyHint: true,
                destructiveHint: false,
                idempotentHint: true,
                openWorldHint: true,
            },
            inputSchema: {
                type: 'object',
                additionalProperties: false,
                required: ['productId'],
                properties: {
                    productId: {
                        type: 'string',
                        format: 'uuid',
                        description: 'UUID of the product to retrieve.',
                    },
                },
            },
        },
    },
    {
        writeOperation: true,
        tool: {
            name: 'update_product_inventory',
            description: 'Update stock quantity (and optional integer priceCents or SKU) on a ShopNex variant via PATCH /api/v1/admin/variants/{variantId}. Provide variantId, or productId for a single-variant product. Defaults to confirm=false (dry-run preview); pass confirm=true to apply the change. Requires write_products scope.',
            annotations: {
                title: 'Update Product Inventory',
                readOnlyHint: false,
                destructiveHint: false,
                idempotentHint: true,
                openWorldHint: true,
            },
            inputSchema: {
                type: 'object',
                additionalProperties: false,
                required: ['inventoryQuantity'],
                properties: {
                    inventoryQuantity: {
                        type: 'integer',
                        minimum: 0,
                        maximum: 1000000,
                        description: 'New non-negative stock quantity for the target variant.',
                    },
                    variantId: {
                        type: 'string',
                        format: 'uuid',
                        description: 'UUID of the product variant to update.',
                    },
                    productId: {
                        type: 'string',
                        format: 'uuid',
                        description: 'UUID of a single-variant product when variantId is not yet known; resolves the sole variant automatically.',
                    },
                    priceCents: {
                        type: 'integer',
                        minimum: 0,
                        description: 'Optional updated variant price in integer cents (for example 2500 for 25.00).',
                    },
                    sku: {
                        type: 'string',
                        minLength: 1,
                        maxLength: 100,
                        description: 'Optional updated SKU code.',
                    },
                    confirm: {
                        type: 'boolean',
                        default: false,
                        description: 'Safety gate: false (default) previews the change without modifying the store; true commits the update.',
                    },
                },
            },
        },
    },
    {
        writeOperation: false,
        tool: {
            name: 'list_orders',
            description: 'List ShopNex orders with pagination (?limit=&offset= or page) and optional filters for financialStatus, fulfillmentStatus, cancelled state, customerId, or search (#1001, email, customer name). Requires read_orders scope.',
            annotations: {
                title: 'List Orders',
                readOnlyHint: true,
                destructiveHint: false,
                idempotentHint: true,
                openWorldHint: true,
            },
            inputSchema: {
                type: 'object',
                additionalProperties: false,
                properties: {
                    ...paginationProperties,
                    financialStatus: {
                        type: 'string',
                        enum: [...SHOPNEX_FINANCIAL_STATUSES],
                        description: 'Filter orders by payment status.',
                    },
                    fulfillmentStatus: {
                        type: 'string',
                        enum: [...SHOPNEX_FULFILLMENT_STATUSES],
                        description: 'Filter orders by fulfillment status.',
                    },
                    cancelled: {
                        type: 'boolean',
                        description: 'true returns only cancelled orders; false returns only open (non-cancelled) orders.',
                    },
                    customerId: {
                        type: 'string',
                        format: 'uuid',
                        description: 'Filter orders placed by a specific customer UUID.',
                    },
                    search: {
                        type: 'string',
                        minLength: 1,
                        maxLength: 200,
                        description: 'Search by order number (1001 or #1001), customer email, or customer name.',
                    },
                },
            },
        },
    },
    {
        writeOperation: false,
        tool: {
            name: 'list_customers',
            description: 'List ShopNex customers with pagination (?limit=&offset= or page) and optional search across email, name, or phone. Requires read_customers scope.',
            annotations: {
                title: 'List Customers',
                readOnlyHint: true,
                destructiveHint: false,
                idempotentHint: true,
                openWorldHint: true,
            },
            inputSchema: {
                type: 'object',
                additionalProperties: false,
                properties: {
                    ...paginationProperties,
                    search: {
                        type: 'string',
                        minLength: 1,
                        maxLength: 200,
                        description: 'Search customers by email, name, or phone number.',
                    },
                },
            },
        },
    },
    {
        writeOperation: false,
        tool: {
            name: 'shop_analytics',
            description: 'Retrieve ShopNex store analytics overview (/api/v1/admin/analytics/overview): sales, order count, average order value, returning customer rate vs. the previous period, daily series, top 5 products, and unfulfilled/unpaid attention queues. Requires read_orders scope.',
            annotations: {
                title: 'Shop Analytics Overview',
                readOnlyHint: true,
                destructiveHint: false,
                idempotentHint: true,
                openWorldHint: true,
            },
            inputSchema: {
                type: 'object',
                additionalProperties: false,
                properties: {
                    days: {
                        type: 'integer',
                        minimum: 1,
                        maximum: 365,
                        default: 30,
                        description: 'Length of the reporting window in whole days ending today (1-365, default 30).',
                    },
                    timezone: {
                        type: 'string',
                        default: 'UTC',
                        description: 'IANA timezone used to slice daily boundaries (for example "UTC" or "Europe/Berlin").',
                    },
                },
            },
        },
    },
];
export function getEnabledStaticTools(readOnly) {
    return SHOPNEX_TOOL_SCHEMAS.filter((entry) => !(readOnly && entry.writeOperation)).map((entry) => entry.tool);
}
//# sourceMappingURL=tool-schemas.js.map
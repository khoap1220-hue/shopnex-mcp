export const SERVER_NAME = 'shopnex-mcp';
export const SERVER_VERSION = '0.1.2';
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
export class ShopNexPromptError extends Error {
    constructor(message) {
        super(message);
        this.name = 'ShopNexPromptError';
    }
}
export const SHOPNEX_PROMPT_DEFINITIONS = [
    {
        name: 'daily-order-and-inventory-audit',
        description: 'Run a daily ShopNex store operations audit covering revenue analytics, paid unfulfilled orders, and variant stock health.',
        arguments: [
            {
                name: 'days',
                description: 'Analytics reporting window in days ending today (default: "7").',
                required: false,
            },
            {
                name: 'timezone',
                description: 'IANA timezone for daily analytics boundaries (default: "UTC").',
                required: false,
            },
        ],
    },
    {
        name: 'flag-low-stock-skus',
        description: 'Scan the ShopNex product catalog for variants below a reorder threshold and prepare safe dry-run restock previews.',
        arguments: [
            {
                name: 'threshold',
                description: 'Minimum safe variant stock quantity before flagging a SKU (default: "10").',
                required: false,
            },
            {
                name: 'search',
                description: 'Optional product title, slug, or SKU filter.',
                required: false,
            },
        ],
    },
];
function normalizeShopNexPromptArg(rawArgs, key) {
    const val = rawArgs?.[key];
    if (typeof val !== 'string')
        return undefined;
    const trimmed = val.trim();
    return trimmed.length > 0 ? trimmed : undefined;
}
export function getShopNexPromptResult(name, rawArgs) {
    if (name === 'daily-order-and-inventory-audit') {
        const days = normalizeShopNexPromptArg(rawArgs, 'days') ?? '7';
        const timezone = normalizeShopNexPromptArg(rawArgs, 'timezone') ?? 'UTC';
        return {
            description: `ShopNex ${days}-day operations, fulfillment queue, and inventory audit (${timezone}).`,
            messages: [
                {
                    role: 'user',
                    content: {
                        type: 'text',
                        text: [
                            `Run a daily ShopNex operations audit over the past ${days} day(s) in timezone "${timezone}":`,
                            `1. Call \`shop_analytics\` with days=${days} and timezone="${timezone}" to review revenue, AOV, top products, and attention counts.`,
                            '2. Call `list_orders` with `financialStatus="paid"`, `fulfillmentStatus="unfulfilled"`, and `cancelled=false` to list orders awaiting shipment.',
                            '3. Call `list_products` (limit=50) to verify stock availability for top-selling and unfulfilled items.',
                            '4. Present a concise operations summary highlighting revenue deltas, fulfillment blockers, and restock priorities.',
                        ].join('\n'),
                    },
                },
            ],
        };
    }
    if (name === 'flag-low-stock-skus') {
        const threshold = normalizeShopNexPromptArg(rawArgs, 'threshold') ?? '10';
        const parsedThreshold = Number(threshold);
        if (!Number.isInteger(parsedThreshold) || parsedThreshold < 0) {
            throw new ShopNexPromptError(`Invalid "threshold" argument "${threshold}" for prompt "flag-low-stock-skus": expected a non-negative integer.`);
        }
        const search = normalizeShopNexPromptArg(rawArgs, 'search');
        const searchClause = search ? ` filtered by search="${search}"` : '';
        return {
            description: `Low-stock SKU scan (inventoryQuantity < ${parsedThreshold}) with dry-run restock previews.`,
            messages: [
                {
                    role: 'user',
                    content: {
                        type: 'text',
                        text: [
                            `Scan the ShopNex catalog${searchClause} for variants with inventoryQuantity < ${parsedThreshold}:`,
                            `1. Call \`list_products\`${search ? ` with search="${search}" and limit=100` : ' with limit=100'} and paginate until all active products are checked.`,
                            `2. Identify every variant whose \`inventoryQuantity\` is strictly below ${parsedThreshold} (calling \`get_product\` when full variant details are needed).`,
                            '3. Output a markdown table of low-stock SKUs (`productTitle`, `variantId`, `sku`, `inventoryQuantity`, `priceCents`).',
                            '4. If restocking is needed, preview updates strictly via `update_product_inventory` with `confirm=false` (dry-run) first.',
                        ].join('\n'),
                    },
                },
            ],
        };
    }
    throw new ShopNexPromptError(`Unknown prompt "${name}".`);
}
//# sourceMappingURL=tool-schemas.js.map
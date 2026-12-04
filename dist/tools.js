import { z } from 'zod';
import { ShopNexApiError } from './client.js';
import { FINANCIAL_STATUSES, FULFILLMENT_STATUSES, buildPaginatedEnvelope, formatMoneyCents, } from './types.js';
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
const paginationZodShape = {
    limit: z.number().int().min(1).max(100).default(20),
    page: z.number().int().min(1).optional(),
    offset: z.number().int().min(0).optional(),
};
export function resolvePagination(input) {
    const offset = input.offset !== undefined ? input.offset : ((input.page ?? 1) - 1) * input.limit;
    return { limit: input.limit, offset };
}
const validIanaTimezone = z.string().refine((tz) => {
    try {
        new Intl.DateTimeFormat('en', { timeZone: tz });
        return true;
    }
    catch {
        return false;
    }
}, { message: 'Invalid IANA timezone (examples: "UTC", "America/New_York", "Europe/Berlin")' });
const listProductsSchema = z
    .object({
    ...paginationZodShape,
    search: z.string().trim().min(1).max(200).optional(),
    customField: z.array(z.string().trim().min(1).max(300)).max(10).optional(),
})
    .strict();
const getProductSchema = z
    .object({
    productId: z.uuid(),
})
    .strict();
const updateProductInventorySchema = z
    .object({
    inventoryQuantity: z.number().int().min(0).max(1_000_000),
    variantId: z.uuid().optional(),
    productId: z.uuid().optional(),
    priceCents: z.number().int().min(0).optional(),
    sku: z.string().trim().min(1).max(100).optional(),
    confirm: z.boolean().default(false),
})
    .strict();
const listOrdersSchema = z
    .object({
    ...paginationZodShape,
    financialStatus: z.enum(FINANCIAL_STATUSES).optional(),
    fulfillmentStatus: z.enum(FULFILLMENT_STATUSES).optional(),
    cancelled: z.boolean().optional(),
    customerId: z.uuid().optional(),
    search: z.string().trim().min(1).max(200).optional(),
})
    .strict();
const listCustomersSchema = z
    .object({
    ...paginationZodShape,
    search: z.string().trim().min(1).max(200).optional(),
})
    .strict();
const shopAnalyticsSchema = z
    .object({
    days: z.number().int().min(1).max(365).default(30),
    timezone: validIanaTimezone.default('UTC'),
})
    .strict();
function computeDeltaPercent(current, previous) {
    if (previous === 0)
        return current === 0 ? 0 : null;
    return Math.round(((current - previous) / previous) * 10_000) / 100;
}
function okResult(summary, data) {
    return {
        content: [
            {
                type: 'text',
                text: `${summary}\n\n${JSON.stringify(data, null, 2)}`,
            },
        ],
        structuredContent: data,
    };
}
function errResult(message) {
    return {
        content: [{ type: 'text', text: message }],
        isError: true,
    };
}
export const ALL_TOOL_DEFINITIONS = [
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
        execute: async (client, rawArgs) => {
            const parsed = listProductsSchema.parse(rawArgs);
            const { limit, offset } = resolvePagination(parsed);
            const response = await client.listProducts({
                limit,
                offset,
                search: parsed.search,
                customField: parsed.customField,
            });
            const summarized = response.items.map((product) => {
                const totalInventory = product.variants.reduce((sum, v) => sum + v.inventoryQuantity, 0);
                return {
                    id: product.id,
                    slug: product.slug,
                    title: product.title,
                    status: product.status,
                    vendor: product.vendor,
                    productType: product.productType,
                    priceCents: product.priceCents,
                    variantCount: product.variants.length,
                    totalInventory,
                    variants: product.variants.map((v) => ({
                        id: v.id,
                        title: v.title,
                        sku: v.sku,
                        priceCents: v.priceCents,
                        inventoryQuantity: v.inventoryQuantity,
                        available: v.available,
                    })),
                };
            });
            const envelope = buildPaginatedEnvelope(summarized, response.total, limit, offset);
            return okResult(`Returned ${envelope.count} of ${envelope.total} product(s) (page ${envelope.page}, offset ${envelope.offset}).`, envelope);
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
        execute: async (client, rawArgs) => {
            const { productId } = getProductSchema.parse(rawArgs);
            const product = await client.getProduct(productId);
            const totalInventory = product.variants.reduce((sum, v) => sum + v.inventoryQuantity, 0);
            return okResult(`Product "${product.title}" (${product.status}) — ${product.variants.length} variant(s), ${totalInventory} total unit(s) in stock.`, { product });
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
        execute: async (client, rawArgs) => {
            const parsed = updateProductInventorySchema.parse(rawArgs);
            if (!parsed.variantId && !parsed.productId) {
                return errResult('Validation error: provide either variantId or productId to identify the target variant.');
            }
            let resolvedVariantId = parsed.variantId;
            let currentSnapshot = {};
            if (parsed.productId) {
                const product = await client.getProduct(parsed.productId);
                if (resolvedVariantId) {
                    const matched = product.variants.find((v) => v.id === resolvedVariantId);
                    if (!matched) {
                        return errResult(`Variant ${resolvedVariantId} does not belong to product "${product.title}" (${product.id}).`);
                    }
                    currentSnapshot = {
                        productTitle: product.title,
                        variantTitle: matched.title,
                        previousInventoryQuantity: matched.inventoryQuantity,
                        previousPriceCents: matched.priceCents,
                        previousSku: matched.sku,
                    };
                }
                else if (product.variants.length === 1 && product.variants[0]) {
                    const sole = product.variants[0];
                    resolvedVariantId = sole.id;
                    currentSnapshot = {
                        productTitle: product.title,
                        variantTitle: sole.title,
                        previousInventoryQuantity: sole.inventoryQuantity,
                        previousPriceCents: sole.priceCents,
                        previousSku: sole.sku,
                    };
                }
                else {
                    const choices = product.variants.map((v) => `${v.id} (${v.title}, stock=${v.inventoryQuantity})`).join('; ');
                    return errResult(`Product "${product.title}" has ${product.variants.length} variants. Specify variantId explicitly: ${choices}`);
                }
            }
            const targetVariantId = resolvedVariantId;
            const patch = {
                inventoryQuantity: parsed.inventoryQuantity,
                ...(parsed.priceCents !== undefined ? { priceCents: parsed.priceCents } : {}),
                ...(parsed.sku !== undefined ? { sku: parsed.sku } : {}),
            };
            if (!parsed.confirm) {
                return okResult(`Dry-run preview (no changes written). Re-run update_product_inventory with confirm=true to update variant ${targetVariantId}.`, {
                    dryRun: true,
                    applied: false,
                    variantId: targetVariantId,
                    ...currentSnapshot,
                    proposedPatch: patch,
                });
            }
            const updatedVariant = await client.updateVariant(targetVariantId, patch);
            return okResult(`Updated variant ${updatedVariant.id}: inventoryQuantity=${updatedVariant.inventoryQuantity} (available=${updatedVariant.available}).`, {
                dryRun: false,
                applied: true,
                ...currentSnapshot,
                variant: updatedVariant,
            });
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
                        enum: [...FINANCIAL_STATUSES],
                        description: 'Filter orders by payment status.',
                    },
                    fulfillmentStatus: {
                        type: 'string',
                        enum: [...FULFILLMENT_STATUSES],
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
        execute: async (client, rawArgs) => {
            const parsed = listOrdersSchema.parse(rawArgs);
            const { limit, offset } = resolvePagination(parsed);
            const response = await client.listOrders({
                limit,
                offset,
                financialStatus: parsed.financialStatus,
                fulfillmentStatus: parsed.fulfillmentStatus,
                cancelled: parsed.cancelled,
                customerId: parsed.customerId,
                search: parsed.search,
            });
            const formattedOrders = response.items.map((order) => ({
                ...order,
                orderLabel: `#${order.orderNumber}`,
                totalFormatted: formatMoneyCents(order.totalCents, order.currency),
            }));
            const envelope = buildPaginatedEnvelope(formattedOrders, response.total, limit, offset);
            return okResult(`Returned ${envelope.count} of ${envelope.total} order(s) (page ${envelope.page}, offset ${envelope.offset}).`, envelope);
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
        execute: async (client, rawArgs) => {
            const parsed = listCustomersSchema.parse(rawArgs);
            const { limit, offset } = resolvePagination(parsed);
            const response = await client.listCustomers({
                limit,
                offset,
                search: parsed.search,
            });
            const envelope = buildPaginatedEnvelope(response.items, response.total, limit, offset);
            return okResult(`Returned ${envelope.count} of ${envelope.total} customer(s) (page ${envelope.page}, offset ${envelope.offset}).`, envelope);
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
        execute: async (client, rawArgs) => {
            const { days, timezone } = shopAnalyticsSchema.parse(rawArgs);
            const [overview, shopResult] = await Promise.all([
                client.getAnalyticsOverview({ days, timezone }),
                client.getShop().then((shop) => shop, () => null),
            ]);
            const currency = shopResult?.currency ?? 'USD';
            const payload = {
                shop: shopResult
                    ? { id: shopResult.id, name: shopResult.name, slug: shopResult.slug, currency: shopResult.currency }
                    : null,
                period: { days, timezone },
                current: {
                    ...overview.current,
                    salesFormatted: formatMoneyCents(overview.current.salesCents, currency),
                    averageOrderFormatted: formatMoneyCents(overview.current.averageOrderCents, currency),
                },
                previous: {
                    ...overview.previous,
                    salesFormatted: formatMoneyCents(overview.previous.salesCents, currency),
                    averageOrderFormatted: formatMoneyCents(overview.previous.averageOrderCents, currency),
                },
                changesPct: {
                    salesPct: computeDeltaPercent(overview.current.salesCents, overview.previous.salesCents),
                    ordersPct: computeDeltaPercent(overview.current.orders, overview.previous.orders),
                    averageOrderPct: computeDeltaPercent(overview.current.averageOrderCents, overview.previous.averageOrderCents),
                },
                attention: overview.attention,
                topProducts: overview.topProducts.map((item) => ({
                    ...item,
                    salesFormatted: formatMoneyCents(item.salesCents, currency),
                })),
                series: overview.series,
            };
            const summary = [
                `${shopResult?.name ?? 'Shop'} (${days}d, ${timezone}):`,
                `sales ${payload.current.salesFormatted} (prev ${payload.previous.salesFormatted}),`,
                `orders ${overview.current.orders} (prev ${overview.previous.orders}),`,
                `AOV ${payload.current.averageOrderFormatted},`,
                `attention: ${overview.attention.unfulfilled} unfulfilled / ${overview.attention.unpaid} unpaid.`,
            ].join(' ');
            return okResult(summary, payload);
        },
    },
];
export function getEnabledToolDefinitions(readOnly) {
    return ALL_TOOL_DEFINITIONS.filter((entry) => !(readOnly && entry.writeOperation));
}
export async function dispatchToolCall(client, readOnly, name, rawArgs) {
    const definition = ALL_TOOL_DEFINITIONS.find((entry) => entry.tool.name === name);
    if (!definition) {
        return errResult(`Unknown tool "${name}".`);
    }
    if (readOnly && definition.writeOperation) {
        return errResult(`Tool "${name}" is disabled because SHOPNEX_READ_ONLY is enabled. Unset SHOPNEX_READ_ONLY to allow write operations.`);
    }
    try {
        client.assertConfigured();
        return await definition.execute(client, rawArgs ?? {});
    }
    catch (error) {
        if (error instanceof z.ZodError) {
            const issues = error.issues
                .map((issue) => `${issue.path.length ? issue.path.join('.') : 'input'}: ${issue.message}`)
                .join('; ');
            return errResult(`Invalid tool input for "${name}": ${issues}`);
        }
        if (error instanceof ShopNexApiError) {
            return errResult(error.message);
        }
        const detail = error instanceof Error ? error.message : String(error);
        return errResult(`Unexpected error in "${name}": ${detail}`);
    }
}
//# sourceMappingURL=tools.js.map
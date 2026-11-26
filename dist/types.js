export const PRODUCT_STATUSES = ['draft', 'active', 'archived'];
export const FINANCIAL_STATUSES = [
    'pending',
    'authorized',
    'partially_paid',
    'paid',
    'partially_refunded',
    'refunded',
    'voided',
];
export const FULFILLMENT_STATUSES = ['unfulfilled', 'partially_fulfilled', 'fulfilled'];
/**
 * Formats integer cents into major currency units using exact integer division
 * (zero IEEE-754 floating-point arithmetic on money).
 */
export function formatMoneyCents(cents, currency = 'USD') {
    const truncated = Math.trunc(cents);
    const sign = truncated < 0 ? '-' : '';
    const abs = BigInt(Math.abs(truncated));
    const whole = abs / 100n;
    const fraction = (abs % 100n).toString().padStart(2, '0');
    return `${sign}${whole.toString()}.${fraction} ${currency.toUpperCase()}`;
}
export function buildPaginatedEnvelope(items, total, limit, offset) {
    const nextOffset = offset + items.length < total ? offset + limit : null;
    return {
        items,
        total,
        count: items.length,
        limit,
        offset,
        page: Math.floor(offset / limit) + 1,
        hasMore: nextOffset !== null,
        nextOffset,
    };
}
//# sourceMappingURL=types.js.map
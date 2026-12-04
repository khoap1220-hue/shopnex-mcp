const SCOPE_HINT_REGEX = /needs the ([a-z_]+) scope/i;
export class ShopNexApiError extends Error {
    status;
    code;
    requiredScope;
    constructor(options) {
        super(options.message);
        this.name = 'ShopNexApiError';
        this.status = options.status;
        this.code = options.code;
        this.requiredScope = options.requiredScope ?? null;
    }
}
export class ShopNexClient {
    config;
    fetchImpl;
    constructor(config, fetchImpl = globalThis.fetch) {
        this.config = config;
        this.fetchImpl = fetchImpl;
    }
    assertConfigured() {
        if (!this.config.apiKey) {
            throw new ShopNexApiError({
                status: 401,
                code: 'CONFIG_REQUIRED',
                message: 'Configuration required: set SHOPNEX_API_KEY in your MCP client config (ShopNex Admin -> Settings -> API tokens).',
            });
        }
    }
    async getShop() {
        return this.request('GET', '/admin/shop');
    }
    async listProducts(params) {
        const query = new URLSearchParams();
        query.set('limit', String(params.limit));
        query.set('offset', String(params.offset));
        if (params.search)
            query.set('search', params.search);
        if (params.customField) {
            for (const filter of params.customField) {
                query.append('customField', filter);
            }
        }
        return this.request('GET', '/admin/products', { query });
    }
    async getProduct(productId) {
        return this.request('GET', `/admin/products/${encodeURIComponent(productId)}`);
    }
    async updateVariant(variantId, patch) {
        return this.request('PATCH', `/admin/variants/${encodeURIComponent(variantId)}`, {
            body: patch,
        });
    }
    async listOrders(params) {
        const query = new URLSearchParams();
        query.set('limit', String(params.limit));
        query.set('offset', String(params.offset));
        if (params.customerId)
            query.set('customerId', params.customerId);
        if (params.financialStatus)
            query.set('financialStatus', params.financialStatus);
        if (params.fulfillmentStatus)
            query.set('fulfillmentStatus', params.fulfillmentStatus);
        if (params.cancelled !== undefined)
            query.set('cancelled', String(params.cancelled));
        if (params.search)
            query.set('search', params.search);
        return this.request('GET', '/admin/orders', { query });
    }
    async listCustomers(params) {
        const query = new URLSearchParams();
        query.set('limit', String(params.limit));
        query.set('offset', String(params.offset));
        if (params.search)
            query.set('search', params.search);
        return this.request('GET', '/admin/customers', { query });
    }
    async getAnalyticsOverview(params) {
        const query = new URLSearchParams();
        query.set('days', String(params.days));
        query.set('timezone', params.timezone);
        return this.request('GET', '/admin/analytics/overview', { query });
    }
    async request(method, routePath, options) {
        this.assertConfigured();
        const qs = options?.query?.toString();
        const url = `${this.config.apiBaseUrl}${routePath}${qs ? `?${qs}` : ''}`;
        const headers = {
            Accept: 'application/json',
            Authorization: `Bearer ${this.config.apiKey}`,
            'User-Agent': 'shopnex-mcp/0.1.1',
        };
        if (options?.body !== undefined) {
            headers['Content-Type'] = 'application/json';
        }
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), this.config.timeoutMs);
        let response;
        try {
            response = await this.fetchImpl(url, {
                method,
                headers,
                body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
                signal: controller.signal,
            });
        }
        catch (error) {
            if (error instanceof DOMException && error.name === 'AbortError') {
                throw new ShopNexApiError({
                    status: 408,
                    code: 'REQUEST_TIMEOUT',
                    message: `ShopNex API request timed out after ${this.config.timeoutMs}ms (${method} ${routePath})`,
                });
            }
            const detail = error instanceof Error ? error.message : String(error);
            throw new ShopNexApiError({
                status: 503,
                code: 'NETWORK_ERROR',
                message: `Could not reach ShopNex API at ${this.config.apiBaseUrl}: ${detail}`,
            });
        }
        finally {
            clearTimeout(timer);
        }
        const rawText = await response.text();
        let parsed = null;
        if (rawText) {
            try {
                parsed = JSON.parse(rawText);
            }
            catch {
                parsed = null;
            }
        }
        if (!response.ok) {
            throw this.toApiError(response.status, method, routePath, parsed, rawText);
        }
        return parsed;
    }
    toApiError(status, method, routePath, parsed, rawText) {
        const obj = typeof parsed === 'object' && parsed !== null ? parsed : null;
        const serverMessage = (typeof obj?.message === 'string' && obj.message) ||
            (typeof obj?.error === 'string' && obj.error) ||
            rawText.slice(0, 240).trim();
        const dataObj = obj && typeof obj.data === 'object' && obj.data !== null ? obj.data : null;
        const serverCode = (typeof dataObj?.code === 'string' && dataObj.code) ||
            (typeof obj?.code === 'string' && obj.code) ||
            `HTTP_${status}`;
        if (status === 401) {
            return new ShopNexApiError({
                status,
                code: 'UNAUTHORIZED',
                message: 'Authentication failed (HTTP 401): Invalid or revoked ShopNex API token. Create a valid sk_... token in ShopNex Admin -> Settings -> API tokens.',
            });
        }
        if (status === 403) {
            const scopeMatch = serverMessage.match(SCOPE_HINT_REGEX);
            const requiredScope = scopeMatch?.[1] ?? null;
            const hint = requiredScope
                ? `Grant the "${requiredScope}" scope (or its write_* superset) in ShopNex Admin -> Settings -> API tokens.`
                : serverMessage || 'Your API token does not have permission for this endpoint.';
            return new ShopNexApiError({
                status,
                code: 'FORBIDDEN',
                requiredScope,
                message: `Permission denied (HTTP 403) on ${method} ${routePath}: ${hint}`,
            });
        }
        if (status === 404) {
            return new ShopNexApiError({
                status,
                code: 'NOT_FOUND',
                message: `Resource not found (HTTP 404) on ${method} ${routePath}${serverMessage ? `: ${serverMessage}` : ''}`,
            });
        }
        return new ShopNexApiError({
            status,
            code: serverCode,
            message: `ShopNex API error (HTTP ${status}) on ${method} ${routePath}${serverMessage ? `: ${serverMessage}` : ''}`,
        });
    }
}
//# sourceMappingURL=client.js.map
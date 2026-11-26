export interface ShopNexConfig {
    /** Normalized `/api/v1` base URL without a trailing slash, e.g. `https://shop.example.com/api/v1` */
    apiBaseUrl: string;
    /** Raw bearer token (`sk_...` or OAuth access token) without a leading `Bearer ` prefix */
    apiKey: string;
    /** When true, write tools are omitted from `tools/list` and rejected by `tools/call` */
    readOnly: boolean;
    /** Per-request HTTP timeout in milliseconds */
    timeoutMs: number;
}
export declare function redactToken(rawToken: string): string;
/**
 * Normalizes a user-supplied `SHOPNEX_URL` into the exact `/api/v1` REST base URL.
 * Accepts `https://shop.example.com`, `https://shop.example.com/`, `https://shop.example.com/api`,
 * or `https://shop.example.com/api/v1`.
 */
export declare function normalizeApiBaseUrl(rawUrl: string): string;
export declare function normalizeApiKey(rawKey: string): string;
export declare function parseReadOnlyFlag(rawValue: string | undefined): boolean;
export declare function loadConfigFromEnv(env?: NodeJS.ProcessEnv): ShopNexConfig;

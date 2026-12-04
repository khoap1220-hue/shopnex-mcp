import type { Server } from '@modelcontextprotocol/sdk/server/index.js';
export declare const PACKAGE_VERSION = "0.1.2";
export declare const SERVER_CAPABILITIES: {
    readonly capabilities: {
        readonly tools: {};
        readonly prompts: {};
    };
};
export declare function registerPromptHandlers(server: Server): void;
export { ShopNexApiError, ShopNexClient } from './client.js';
export { DEFAULT_SHOPNEX_URL, isUnexpandedTemplate, loadConfigFromEnv, normalizeApiBaseUrl, normalizeApiKey, parseReadOnlyFlag, redactToken, sanitizeEnvValue, type LoadShopNexConfigOptions, type ShopNexConfig, } from './config.js';
export { createShopNexServer, SERVER_NAME, SERVER_VERSION, wireShopNexPromptHandlers, type CreateServerOptions, } from './server.js';
export { getShopNexPromptResult, SHOPNEX_PROMPT_DEFINITIONS, ShopNexPromptError, } from './tool-schemas.js';
export { ALL_TOOL_DEFINITIONS, dispatchToolCall, getEnabledToolDefinitions, resolvePagination } from './tools.js';
export * from './types.js';

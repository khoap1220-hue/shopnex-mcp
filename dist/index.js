import { ErrorCode, GetPromptRequestSchema, ListPromptsRequestSchema, McpError, } from '@modelcontextprotocol/sdk/types.js';
import { getShopNexPromptResult, SHOPNEX_PROMPT_DEFINITIONS, ShopNexPromptError, } from './tool-schemas.js';
export const PACKAGE_VERSION = '0.1.2';
export const SERVER_CAPABILITIES = { capabilities: { tools: {}, prompts: {} } };
export function registerPromptHandlers(server) {
    server.setRequestHandler(ListPromptsRequestSchema, async () => ({
        prompts: [...SHOPNEX_PROMPT_DEFINITIONS],
    }));
    server.setRequestHandler(GetPromptRequestSchema, async (request) => {
        try {
            return getShopNexPromptResult(request.params.name, request.params.arguments);
        }
        catch (error) {
            if (error instanceof ShopNexPromptError) {
                throw new McpError(ErrorCode.InvalidParams, error.message);
            }
            throw error;
        }
    });
}
export { ShopNexApiError, ShopNexClient } from './client.js';
export { DEFAULT_SHOPNEX_URL, isUnexpandedTemplate, loadConfigFromEnv, normalizeApiBaseUrl, normalizeApiKey, parseReadOnlyFlag, redactToken, sanitizeEnvValue, } from './config.js';
export { createShopNexServer, SERVER_NAME, SERVER_VERSION, wireShopNexPromptHandlers, } from './server.js';
export { getShopNexPromptResult, SHOPNEX_PROMPT_DEFINITIONS, ShopNexPromptError, } from './tool-schemas.js';
export { ALL_TOOL_DEFINITIONS, dispatchToolCall, getEnabledToolDefinitions, resolvePagination } from './tools.js';
export * from './types.js';
//# sourceMappingURL=index.js.map
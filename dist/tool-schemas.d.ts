import type { GetPromptResult, Prompt, Tool } from '@modelcontextprotocol/sdk/types.js';
export declare const SERVER_NAME = "shopnex-mcp";
export declare const SERVER_VERSION = "0.1.2";
export declare const SUPPORTED_PROTOCOL_VERSIONS: readonly ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05", "2024-10-07"];
export declare const LATEST_PROTOCOL_VERSION = "2025-11-25";
export declare const SHOPNEX_FINANCIAL_STATUSES: readonly ["pending", "authorized", "partially_paid", "paid", "partially_refunded", "refunded", "voided"];
export declare const SHOPNEX_FULFILLMENT_STATUSES: readonly ["unfulfilled", "partial", "fulfilled", "restocked"];
export interface ShopNexStaticToolEntry {
    writeOperation: boolean;
    tool: Tool;
}
export declare const SHOPNEX_TOOL_SCHEMAS: readonly ShopNexStaticToolEntry[];
export declare function getEnabledStaticTools(readOnly: boolean): Tool[];
export declare class ShopNexPromptError extends Error {
    constructor(message: string);
}
export declare const SHOPNEX_PROMPT_DEFINITIONS: readonly Prompt[];
export declare function getShopNexPromptResult(name: string, rawArgs?: Record<string, unknown>): GetPromptResult;

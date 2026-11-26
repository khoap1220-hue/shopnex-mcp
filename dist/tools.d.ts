import type { Tool } from '@modelcontextprotocol/sdk/types.js';
import { type ShopNexClient } from './client.js';
export interface ToolExecutionResult {
    [key: string]: unknown;
    content: Array<{
        type: 'text';
        text: string;
    }>;
    structuredContent?: Record<string, unknown>;
    isError?: boolean;
}
export interface ShopNexToolDefinition {
    tool: Tool;
    writeOperation: boolean;
    execute: (client: ShopNexClient, rawArgs: Record<string, unknown>) => Promise<ToolExecutionResult>;
}
export declare function resolvePagination(input: {
    limit: number;
    page?: number;
    offset?: number;
}): {
    limit: number;
    offset: number;
};
export declare const ALL_TOOL_DEFINITIONS: readonly ShopNexToolDefinition[];
export declare function getEnabledToolDefinitions(readOnly: boolean): ShopNexToolDefinition[];
export declare function dispatchToolCall(client: ShopNexClient, readOnly: boolean, name: string, rawArgs: Record<string, unknown> | undefined): Promise<ToolExecutionResult>;

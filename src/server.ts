import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import {
  CallToolRequestSchema,
  ErrorCode,
  GetPromptRequestSchema,
  ListPromptsRequestSchema,
  ListToolsRequestSchema,
  McpError,
} from '@modelcontextprotocol/sdk/types.js'
import { ShopNexClient } from './client.js'
import type { ShopNexConfig } from './config.js'
import {
  getShopNexPromptResult,
  SERVER_NAME,
  SERVER_VERSION,
  SHOPNEX_PROMPT_DEFINITIONS,
  ShopNexPromptError,
} from './tool-schemas.js'
import { dispatchToolCall, getEnabledToolDefinitions } from './tools.js'

export { SERVER_NAME, SERVER_VERSION }

export interface CreateServerOptions {
  config: ShopNexConfig
  client?: ShopNexClient
}

export function wireShopNexPromptHandlers(server: Server): void {
  server.setRequestHandler(ListPromptsRequestSchema, async () => ({
    prompts: [...SHOPNEX_PROMPT_DEFINITIONS],
  }))

  server.setRequestHandler(GetPromptRequestSchema, async (request) => {
    const rawArgs =
      typeof request.params.arguments === 'object' && request.params.arguments !== null
        ? (request.params.arguments as Record<string, unknown>)
        : undefined
    try {
      return getShopNexPromptResult(request.params.name, rawArgs)
    } catch (error) {
      if (error instanceof ShopNexPromptError) {
        throw new McpError(ErrorCode.InvalidParams, error.message)
      }
      throw error
    }
  })
}

export function createShopNexServer(options: CreateServerOptions): Server {
  const client = options.client ?? new ShopNexClient(options.config)
  const enabledTools = getEnabledToolDefinitions(options.config.readOnly)

  const server = new Server(
    {
      name: SERVER_NAME,
      version: SERVER_VERSION,
    },
    {
      capabilities: {
        tools: {},
        prompts: {},
      },
    },
  )

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: enabledTools.map((entry) => entry.tool),
  }))

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const args =
      typeof request.params.arguments === 'object' && request.params.arguments !== null
        ? (request.params.arguments as Record<string, unknown>)
        : undefined
    return dispatchToolCall(client, options.config.readOnly, request.params.name, args)
  })

  wireShopNexPromptHandlers(server)

  return server
}

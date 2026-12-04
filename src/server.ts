import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js'
import { ShopNexClient } from './client.js'
import type { ShopNexConfig } from './config.js'
import { dispatchToolCall, getEnabledToolDefinitions } from './tools.js'

export const SERVER_NAME = 'shopnex-mcp'
export const SERVER_VERSION = '0.1.1'

export interface CreateServerOptions {
  config: ShopNexConfig
  client?: ShopNexClient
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

  return server
}

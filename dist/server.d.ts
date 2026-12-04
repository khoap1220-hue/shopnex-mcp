import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { ShopNexClient } from './client.js';
import type { ShopNexConfig } from './config.js';
export declare const SERVER_NAME = "shopnex-mcp";
export declare const SERVER_VERSION = "0.1.1";
export interface CreateServerOptions {
    config: ShopNexConfig;
    client?: ShopNexClient;
}
export declare function createShopNexServer(options: CreateServerOptions): Server;

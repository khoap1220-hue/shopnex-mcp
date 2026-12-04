import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { ShopNexClient } from './client.js';
import type { ShopNexConfig } from './config.js';
import { SERVER_NAME, SERVER_VERSION } from './tool-schemas.js';
export { SERVER_NAME, SERVER_VERSION };
export interface CreateServerOptions {
    config: ShopNexConfig;
    client?: ShopNexClient;
}
export declare function wireShopNexPromptHandlers(server: Server): void;
export declare function createShopNexServer(options: CreateServerOptions): Server;

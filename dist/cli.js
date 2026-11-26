#!/usr/bin/env node
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { loadConfigFromEnv } from './config.js';
import { createShopNexServer } from './server.js';
async function main() {
    let config;
    try {
        config = loadConfigFromEnv(process.env);
    }
    catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        process.stderr.write(`[shopnex-mcp] Configuration error: ${detail}\n`);
        process.exit(1);
    }
    const server = createShopNexServer({ config });
    const transport = new StdioServerTransport();
    const shutdown = async () => {
        await server.close().catch(() => undefined);
        process.exit(0);
    };
    process.once('SIGINT', () => void shutdown());
    process.once('SIGTERM', () => void shutdown());
    await server.connect(transport);
}
main().catch((error) => {
    const detail = error instanceof Error ? error.message : String(error);
    process.stderr.write(`[shopnex-mcp] Fatal startup error: ${detail}\n`);
    process.exit(1);
});
//# sourceMappingURL=cli.js.map
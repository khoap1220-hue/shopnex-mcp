import { spawn } from 'node:child_process'
import { createServer, type IncomingMessage, type Server as HttpServer, type ServerResponse } from 'node:http'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { ShopNexClient } from '../src/client.js'
import {
  isUnexpandedTemplate,
  loadConfigFromEnv,
  normalizeApiBaseUrl,
  normalizeApiKey,
  redactToken,
  sanitizeEnvValue,
} from '../src/config.js'
import { createShopNexServer, PACKAGE_VERSION, SERVER_VERSION } from '../src/index.js'
import { dispatchToolCall } from '../src/tools.js'
import { formatMoneyCents } from '../src/types.js'

const VALID_TOKEN = 'sk_test_9f8e7d6c5b4a3210fedcba9876543210'
const LIMITED_READ_ONLY_SCOPE_TOKEN = 'sk_readonly_scope_token_1234567890'
const PRODUCT_ID = '550e8400-e29b-41d4-a716-446655440000'
const VARIANT_ID = '660e8400-e29b-41d4-a716-446655440001'
const MULTI_PRODUCT_ID = '770e8400-e29b-41d4-a716-446655440002'
const CUSTOMER_ID = '880e8400-e29b-41d4-a716-446655440003'

interface RecordedRequest {
  method: string
  pathname: string
  searchParams: Record<string, string | string[]>
  authHeader: string | undefined
  body: unknown
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify(payload))
}

async function readBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
  }
  const raw = Buffer.concat(chunks).toString('utf8')
  return raw ? (JSON.parse(raw) as unknown) : undefined
}

describe('ShopNex MCP Server — Config, REST Client, Pagination, Safety Gates & Stdio Handshake', () => {
  let httpServer: HttpServer
  let baseUrl = ''
  let currentStock = 18
  const recorded: RecordedRequest[] = []

  beforeAll(async () => {
    httpServer = createServer(async (req, res) => {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1')
      const body = await readBody(req)
      const paramsObj: Record<string, string | string[]> = {}
      for (const key of new Set(url.searchParams.keys())) {
        const allValues = url.searchParams.getAll(key)
        paramsObj[key] = allValues.length > 1 ? allValues : (allValues[0] ?? '')
      }

      recorded.push({
        method: req.method ?? 'GET',
        pathname: url.pathname,
        searchParams: paramsObj,
        authHeader: req.headers.authorization,
        body,
      })

      const auth = req.headers.authorization
      if (auth !== `Bearer ${VALID_TOKEN}` && auth !== `Bearer ${LIMITED_READ_ONLY_SCOPE_TOKEN}`) {
        sendJson(res, 401, { code: 'UNAUTHORIZED', message: 'Invalid or revoked API token' })
        return
      }

      if (req.method === 'GET' && url.pathname === '/api/v1/admin/shop') {
        sendJson(res, 200, {
          id: 'shop_demo',
          name: 'Nordic Linen Co.',
          slug: 'nordic-linen',
          currency: 'EUR',
          language: 'en',
          storefrontUrl: 'https://linen.example.com',
        })
        return
      }

      if (req.method === 'GET' && url.pathname === '/api/v1/admin/products') {
        const limit = Number(url.searchParams.get('limit') ?? '20')
        const offset = Number(url.searchParams.get('offset') ?? '0')
        const search = url.searchParams.get('search') ?? ''

        const catalog = [
          {
            id: PRODUCT_ID,
            slug: 'linen-overshirt',
            title: 'Linen Overshirt',
            status: 'active',
            description: 'Breathable Baltic linen overshirt',
            descriptionHtml: '<p>Breathable Baltic linen overshirt</p>',
            vendor: 'Nordic Linen',
            productType: 'Apparel',
            isGiftCard: false,
            tags: ['linen', 'summer'],
            priceCents: 12900,
            customFields: { material: 'Linen' },
            images: [],
            collectionSlugs: ['summer'],
            options: [],
            variants: [
              {
                id: VARIANT_ID,
                title: 'Default',
                sku: 'LIN-OVR-01',
                priceCents: 12900,
                compareAtPriceCents: 15900,
                inventoryQuantity: currentStock,
                imageUrl: null,
                available: currentStock > 0,
              },
            ],
            publications: [],
          },
          {
            id: MULTI_PRODUCT_ID,
            slug: 'wool-beanie',
            title: 'Merino Wool Beanie',
            status: 'draft',
            description: null,
            descriptionHtml: null,
            vendor: 'Nordic Linen',
            productType: 'Accessories',
            isGiftCard: false,
            tags: ['wool'],
            priceCents: 3900,
            customFields: {},
            images: [],
            collectionSlugs: [],
            options: [{ id: '990e8400-e29b-41d4-a716-446655440009', name: 'Size', values: ['S', 'L'] }],
            variants: [
              {
                id: '660e8400-e29b-41d4-a716-446655440011',
                title: 'S',
                sku: 'WOL-BNE-S',
                priceCents: 3900,
                compareAtPriceCents: null,
                inventoryQuantity: 5,
                imageUrl: null,
                available: true,
              },
              {
                id: '660e8400-e29b-41d4-a716-446655440012',
                title: 'L',
                sku: 'WOL-BNE-L',
                priceCents: 3900,
                compareAtPriceCents: null,
                inventoryQuantity: 9,
                imageUrl: null,
                available: true,
              },
            ],
            publications: [],
          },
        ].filter((item) => !search || item.title.toLowerCase().includes(search.toLowerCase()))

        sendJson(res, 200, {
          items: catalog.slice(offset, offset + limit),
          total: catalog.length,
        })
        return
      }

      if (req.method === 'GET' && url.pathname === `/api/v1/admin/products/${PRODUCT_ID}`) {
        sendJson(res, 200, {
          id: PRODUCT_ID,
          slug: 'linen-overshirt',
          title: 'Linen Overshirt',
          status: 'active',
          description: 'Breathable Baltic linen overshirt',
          descriptionHtml: '<p>Breathable Baltic linen overshirt</p>',
          vendor: 'Nordic Linen',
          productType: 'Apparel',
          isGiftCard: false,
          tags: ['linen'],
          priceCents: 12900,
          customFields: {},
          images: [],
          collectionSlugs: ['summer'],
          options: [],
          variants: [
            {
              id: VARIANT_ID,
              title: 'Default',
              sku: 'LIN-OVR-01',
              priceCents: 12900,
              compareAtPriceCents: 15900,
              inventoryQuantity: currentStock,
              imageUrl: null,
              available: currentStock > 0,
            },
          ],
        })
        return
      }

      if (req.method === 'GET' && url.pathname === `/api/v1/admin/products/${MULTI_PRODUCT_ID}`) {
        sendJson(res, 200, {
          id: MULTI_PRODUCT_ID,
          slug: 'wool-beanie',
          title: 'Merino Wool Beanie',
          status: 'draft',
          description: null,
          descriptionHtml: null,
          vendor: 'Nordic Linen',
          productType: 'Accessories',
          isGiftCard: false,
          tags: [],
          priceCents: 3900,
          customFields: {},
          images: [],
          collectionSlugs: [],
          options: [{ id: '990e8400-e29b-41d4-a716-446655440009', name: 'Size', values: ['S', 'L'] }],
          variants: [
            {
              id: '660e8400-e29b-41d4-a716-446655440011',
              title: 'S',
              sku: 'WOL-BNE-S',
              priceCents: 3900,
              compareAtPriceCents: null,
              inventoryQuantity: 5,
              imageUrl: null,
              available: true,
            },
            {
              id: '660e8400-e29b-41d4-a716-446655440012',
              title: 'L',
              sku: 'WOL-BNE-L',
              priceCents: 3900,
              compareAtPriceCents: null,
              inventoryQuantity: 9,
              imageUrl: null,
              available: true,
            },
          ],
        })
        return
      }

      if (req.method === 'PATCH' && url.pathname === `/api/v1/admin/variants/${VARIANT_ID}`) {
        if (auth === `Bearer ${LIMITED_READ_ONLY_SCOPE_TOKEN}`) {
          sendJson(res, 403, {
            code: 'FORBIDDEN',
            message: 'This API token needs the write_products scope',
          })
          return
        }
        const patch = body as { inventoryQuantity: number; priceCents?: number; sku?: string }
        currentStock = patch.inventoryQuantity
        sendJson(res, 200, {
          id: VARIANT_ID,
          title: 'Default',
          sku: patch.sku ?? 'LIN-OVR-01',
          priceCents: patch.priceCents ?? 12900,
          compareAtPriceCents: 15900,
          inventoryQuantity: currentStock,
          imageUrl: null,
          available: currentStock > 0,
        })
        return
      }

      if (req.method === 'GET' && url.pathname === '/api/v1/admin/orders') {
        const financialStatus = url.searchParams.get('financialStatus')
        const fulfillmentStatus = url.searchParams.get('fulfillmentStatus')
        const allOrders = [
          {
            id: 'aa0e8400-e29b-41d4-a716-446655440020',
            orderNumber: 1001,
            email: 'klara@example.com',
            customerId: CUSTOMER_ID,
            customerName: 'Klara Lindqvist',
            financialStatus: 'paid',
            fulfillmentStatus: 'unfulfilled',
            currency: 'EUR',
            subtotalCents: 12900,
            shippingCents: 800,
            taxCents: 0,
            discountCents: 0,
            totalCents: 13700,
            cancelledAt: null,
            fulfilledAt: null,
            createdAt: '2026-11-25T10:15:00.000Z',
          },
        ].filter(
          (o) =>
            (!financialStatus || o.financialStatus === financialStatus) &&
            (!fulfillmentStatus || o.fulfillmentStatus === fulfillmentStatus),
        )
        sendJson(res, 200, { items: allOrders, total: allOrders.length })
        return
      }

      if (req.method === 'GET' && url.pathname === '/api/v1/admin/customers') {
        sendJson(res, 200, {
          items: [
            {
              id: CUSTOMER_ID,
              email: 'klara@example.com',
              name: 'Klara Lindqvist',
              phone: '+46701234567',
            },
          ],
          total: 1,
        })
        return
      }

      if (req.method === 'GET' && url.pathname === '/api/v1/admin/analytics/overview') {
        const days = Number(url.searchParams.get('days') ?? '30')
        sendJson(res, 200, {
          current: {
            salesCents: 284500,
            orders: 19,
            averageOrderCents: 14974,
            returningCustomerRate: 0.315,
          },
          previous: {
            salesCents: 210000,
            orders: 15,
            averageOrderCents: 14000,
            returningCustomerRate: 0.25,
          },
          series: Array.from({ length: Math.min(days, 2) }, (_, idx) => ({
            date: `2026-11-2${idx + 4}`,
            previousDate: `2026-10-2${idx + 5}`,
            salesCents: 142250,
            orders: 10 - idx,
            previousSalesCents: 105000,
            previousOrders: 8 - idx,
          })),
          topProducts: [
            {
              productId: PRODUCT_ID,
              title: 'Linen Overshirt',
              imageUrl: null,
              salesCents: 206400,
              units: 16,
            },
          ],
          attention: {
            unfulfilled: 3,
            unpaid: 1,
          },
        })
        return
      }

      sendJson(res, 404, { code: 'NOT_FOUND', message: 'Route not found' })
    })

    await new Promise<void>((resolveListen) => {
      httpServer.listen(0, '127.0.0.1', () => resolveListen())
    })
    const addr = httpServer.address()
    if (!addr || typeof addr === 'string') {
      throw new Error('Failed to bind ephemeral mock server')
    }
    expect([8788, 9334, 9335]).not.toContain(addr.port)
    baseUrl = `http://127.0.0.1:${addr.port}`
  })

  afterAll(async () => {
    await new Promise<void>((resolveClose) => {
      httpServer.close(() => resolveClose())
    })
  })

  it('normalizes SHOPNEX_URL variants, strips accidental Bearer prefixes, and formats integer cents safely', () => {
    expect(normalizeApiBaseUrl('https://shop.example.com')).toBe('https://shop.example.com/api/v1')
    expect(normalizeApiBaseUrl('https://shop.example.com/')).toBe('https://shop.example.com/api/v1')
    expect(normalizeApiBaseUrl('https://shop.example.com/api')).toBe('https://shop.example.com/api/v1')
    expect(normalizeApiBaseUrl('https://shop.example.com/api/v1/')).toBe('https://shop.example.com/api/v1')
    expect(() => normalizeApiBaseUrl('ftp://shop.example.com')).toThrow(/http/i)

    expect(normalizeApiKey('Bearer sk_abc123')).toBe('sk_abc123')
    expect(redactToken('sk_test_9f8e7d6c5b4a3210')).toBe('sk_test...[REDACTED]')

    expect(formatMoneyCents(12900, 'EUR')).toBe('129.00 EUR')
    expect(formatMoneyCents(5, 'USD')).toBe('0.05 USD')
    expect(formatMoneyCents(-199, 'USD')).toBe('-1.99 USD')
  })

  it('sends Authorization: Bearer sk_... and maps page/limit to ShopNex ?limit=&offset=', async () => {
    const config = loadConfigFromEnv({
      SHOPNEX_URL: baseUrl,
      SHOPNEX_API_KEY: VALID_TOKEN,
    })
    const client = new ShopNexClient(config)

    const page1 = await dispatchToolCall(client, false, 'list_products', { limit: 1, page: 1 })
    expect(page1.isError).toBeUndefined()
    expect(page1.structuredContent).toMatchObject({
      total: 2,
      count: 1,
      limit: 1,
      offset: 0,
      page: 1,
      hasMore: true,
      nextOffset: 1,
    })

    const lastReq = recorded.at(-1)!
    expect(lastReq.authHeader).toBe(`Bearer ${VALID_TOKEN}`)
    expect(lastReq.searchParams).toEqual({ limit: '1', offset: '0' })

    const page2 = await dispatchToolCall(client, false, 'list_products', { limit: 1, page: 2 })
    expect(page2.structuredContent).toMatchObject({
      total: 2,
      count: 1,
      limit: 1,
      offset: 1,
      page: 2,
      hasMore: false,
      nextOffset: null,
    })
  })

  it('filters orders, lists customers, and computes shop_analytics with currency & deltas', async () => {
    const client = new ShopNexClient(
      loadConfigFromEnv({
        SHOPNEX_URL: baseUrl,
        SHOPNEX_API_KEY: VALID_TOKEN,
      }),
    )

    const ordersRes = await dispatchToolCall(client, false, 'list_orders', {
      limit: 10,
      financialStatus: 'paid',
      fulfillmentStatus: 'unfulfilled',
    })
    expect(ordersRes.isError).toBeUndefined()
    expect(ordersRes.structuredContent).toMatchObject({
      total: 1,
      count: 1,
    })

    const customersRes = await dispatchToolCall(client, false, 'list_customers', {
      limit: 10,
      search: 'klara',
    })
    expect(customersRes.isError).toBeUndefined()
    expect(customersRes.structuredContent).toMatchObject({ total: 1, count: 1 })

    const analyticsRes = await dispatchToolCall(client, false, 'shop_analytics', {
      days: 14,
      timezone: 'Europe/Berlin',
    })
    expect(analyticsRes.isError).toBeUndefined()
    expect(analyticsRes.structuredContent).toMatchObject({
      shop: { name: 'Nordic Linen Co.', currency: 'EUR' },
      period: { days: 14, timezone: 'Europe/Berlin' },
      current: { salesCents: 284500, salesFormatted: '2845.00 EUR', orders: 19 },
      attention: { unfulfilled: 3, unpaid: 1 },
    })
  })

  it('enforces dry-run preview before mutating stock, blocks multi-variant ambiguity, and respects SHOPNEX_READ_ONLY', async () => {
    const client = new ShopNexClient(
      loadConfigFromEnv({
        SHOPNEX_URL: baseUrl,
        SHOPNEX_API_KEY: VALID_TOKEN,
      }),
    )

    const ambiguous = await dispatchToolCall(client, false, 'update_product_inventory', {
      productId: MULTI_PRODUCT_ID,
      inventoryQuantity: 50,
      confirm: true,
    })
    expect(ambiguous.isError).toBe(true)
    expect(ambiguous.content[0]?.text).toContain('2 variants')

    const preview = await dispatchToolCall(client, false, 'update_product_inventory', {
      productId: PRODUCT_ID,
      inventoryQuantity: 35,
    })
    expect(preview.isError).toBeUndefined()
    expect(preview.structuredContent).toMatchObject({
      dryRun: true,
      applied: false,
      variantId: VARIANT_ID,
      previousInventoryQuantity: 18,
    })
    expect(currentStock).toBe(18)

    const blockedByReadOnly = await dispatchToolCall(client, true, 'update_product_inventory', {
      variantId: VARIANT_ID,
      inventoryQuantity: 35,
      confirm: true,
    })
    expect(blockedByReadOnly.isError).toBe(true)
    expect(blockedByReadOnly.content[0]?.text).toContain('SHOPNEX_READ_ONLY')

    const applied = await dispatchToolCall(client, false, 'update_product_inventory', {
      variantId: VARIANT_ID,
      inventoryQuantity: 35,
      confirm: true,
    })
    expect(applied.isError).toBeUndefined()
    expect(applied.structuredContent).toMatchObject({
      dryRun: false,
      applied: true,
      variant: { id: VARIANT_ID, inventoryQuantity: 35 },
    })
    expect(currentStock).toBe(35)
  })

  it('surfaces actionable 401 token errors and 403 missing-scope hints without leaking secrets', async () => {
    const badClient = new ShopNexClient(
      loadConfigFromEnv({
        SHOPNEX_URL: baseUrl,
        SHOPNEX_API_KEY: 'sk_revoked_secret_do_not_echo_999999',
      }),
    )
    const unauth = await dispatchToolCall(badClient, false, 'list_products', {})
    expect(unauth.isError).toBe(true)
    expect(unauth.content[0]?.text).toContain('HTTP 401')
    expect(unauth.content[0]?.text).not.toContain('sk_revoked_secret_do_not_echo_999999')

    const readScopedClient = new ShopNexClient(
      loadConfigFromEnv({
        SHOPNEX_URL: baseUrl,
        SHOPNEX_API_KEY: LIMITED_READ_ONLY_SCOPE_TOKEN,
      }),
    )
    const forbidden = await dispatchToolCall(readScopedClient, false, 'update_product_inventory', {
      variantId: VARIANT_ID,
      inventoryQuantity: 10,
      confirm: true,
    })
    expect(forbidden.isError).toBe(true)
    expect(forbidden.content[0]?.text).toContain('HTTP 403')
    expect(forbidden.content[0]?.text).toContain('write_products')
  })

  it('completes a real stdio MCP client-server handshake (tools/list + tools/call) over compiled dist/cli.js', async () => {
    const cliEntry = resolve(process.cwd(), 'dist', 'cli.js')
    expect(existsSync(cliEntry), 'Run `npm run build` before `npm test` so dist/cli.js exists').toBe(true)

    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [cliEntry],
      env: {
        ...(process.env as Record<string, string>),
        SHOPNEX_URL: baseUrl,
        SHOPNEX_API_KEY: VALID_TOKEN,
        SHOPNEX_READ_ONLY: '0',
      },
      stderr: 'pipe',
    })

    const mcpClient = new Client({ name: 'shopnex-mcp-e2e-test', version: '0.1.0' })
    await mcpClient.connect(transport)

    try {
      const listed = await mcpClient.listTools()
      expect(listed.tools.map((t) => t.name)).toEqual([
        'list_products',
        'get_product',
        'update_product_inventory',
        'list_orders',
        'list_customers',
        'shop_analytics',
      ])

      const productCall = await mcpClient.callTool({
        name: 'get_product',
        arguments: { productId: PRODUCT_ID },
      })
      expect(productCall.isError).toBeFalsy()
      const firstBlock = (productCall.content as Array<{ type: string; text?: string }>)[0]
      expect(firstBlock?.text).toContain('Linen Overshirt')

      const analyticsCall = await mcpClient.callTool({
        name: 'shop_analytics',
        arguments: { days: 7, timezone: 'UTC' },
      })
      expect(analyticsCall.isError).toBeFalsy()
      const analyticsBlock = (analyticsCall.content as Array<{ type: string; text?: string }>)[0]
      expect(analyticsBlock?.text).toContain('Nordic Linen Co.')
    } finally {
      await mcpClient.close()
    }
  })

  it('sanitizes unexpanded ${user_config.*} templates and completes 0-env stdio tools/list in <100ms', async () => {
    expect(isUnexpandedTemplate('${user_config.shopnex_url}')).toBe(true)
    expect(isUnexpandedTemplate('${SHOPNEX_URL}')).toBe(true)
    expect(sanitizeEnvValue('${user_config.shopnex_api_key}')).toBeUndefined()
    expect(normalizeApiBaseUrl('${user_config.shopnex_url}')).toBe('http://127.0.0.1:3000/api/v1')
    expect(normalizeApiBaseUrl(undefined)).toBe('http://127.0.0.1:3000/api/v1')
    expect(normalizeApiKey('${user_config.shopnex_api_key}', { allowMissing: true })).toBe('')

    const lazyCfg = loadConfigFromEnv(
      {
        SHOPNEX_URL: '${user_config.shopnex_url}',
        SHOPNEX_API_KEY: '${user_config.shopnex_api_key}',
        SHOPNEX_READ_ONLY: '${user_config.shopnex_read_only}',
      },
      { allowMissingApiKey: true },
    )
    expect(lazyCfg.apiBaseUrl).toBe('http://127.0.0.1:3000/api/v1')
    expect(lazyCfg.apiKey).toBe('')

    const lazyClient = new ShopNexClient(lazyCfg)
    const lazyErr = await dispatchToolCall(lazyClient, false, 'list_products', {})
    expect(lazyErr.isError).toBe(true)
    expect(lazyErr.content[0]?.text).toContain('Configuration required: set SHOPNEX_API_KEY')

    const cliEntry = resolve(process.cwd(), 'dist', 'cli.js')
    expect(existsSync(cliEntry)).toBe(true)

    async function probeStdioToolsList(extraEnv: Record<string, string>): Promise<{ tools: string[]; rpcMs: number }> {
      const cleanEnv: Record<string, string> = {}
      for (const key of ['PATH', 'Path', 'SystemRoot', 'HOME', 'USERPROFILE', 'TMP', 'TEMP']) {
        const val = process.env[key]
        if (val !== undefined) cleanEnv[key] = val
      }

      const child = spawn(process.execPath, [cliEntry], {
        env: { ...cleanEnv, ...extraEnv },
        stdio: ['pipe', 'pipe', 'pipe'],
      })

      return await new Promise((resolveProbe, rejectProbe) => {
        let stdoutBuf = ''
        let stderrBuf = ''
        let rpcStartMs = 0

        const timer = setTimeout(() => {
          child.kill()
          rejectProbe(new Error(`Timed out waiting for stdio tools/list: ${stderrBuf}`))
        }, 5000)

        child.stderr.on('data', (chunk: Buffer) => {
          stderrBuf += chunk.toString('utf8')
        })

        child.on('error', (err) => {
          clearTimeout(timer)
          rejectProbe(err)
        })

        child.on('exit', (code) => {
          if (code !== null && code !== 0) {
            clearTimeout(timer)
            rejectProbe(new Error(`CLI exited with ${code}: ${stderrBuf}`))
          }
        })

        child.stdout.on('data', (chunk: Buffer) => {
          stdoutBuf += chunk.toString('utf8')
          const lines = stdoutBuf.split('\n')
          stdoutBuf = lines.pop() ?? ''

          for (const line of lines) {
            const trimmed = line.trim()
            if (!trimmed) continue
            const msg = JSON.parse(trimmed) as { id?: number; result?: { tools?: Array<{ name: string }> } }
            if (msg.id === 0) {
              rpcStartMs = performance.now()
              child.stdin.write(
                `${JSON.stringify({
                  jsonrpc: '2.0',
                  id: 1,
                  method: 'initialize',
                  params: {
                    protocolVersion: '2024-11-05',
                    capabilities: {},
                    clientInfo: { name: 'zero-env-probe', version: '0.1.1' },
                  },
                })}\n` +
                  `${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })}\n` +
                  `${JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} })}\n`,
              )
            } else if (msg.id === 2) {
              const rpcMs = performance.now() - rpcStartMs
              clearTimeout(timer)
              child.stdin.end()
              child.kill()
              resolveProbe({
                tools: (msg.result?.tools ?? []).map((t) => t.name),
                rpcMs,
              })
              return
            }
          }
        })

        child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 0, method: 'ping' })}\n`)
      })
    }

    const zeroEnv = await probeStdioToolsList({})
    expect(zeroEnv.tools).toHaveLength(6)
    expect(zeroEnv.rpcMs).toBeLessThan(100)

    const unexpandedEnv = await probeStdioToolsList({
      SHOPNEX_URL: '${user_config.shopnex_url}',
      SHOPNEX_API_KEY: '${user_config.shopnex_api_key}',
    })
    expect(unexpandedEnv.tools).toHaveLength(6)
    expect(unexpandedEnv.rpcMs).toBeLessThan(100)
  })

  it('serves MCP slash-prompts (prompts/list + prompts/get + validation) over both InMemory and stdio', async () => {
    expect(SERVER_VERSION).toBe('0.1.2')
    expect(PACKAGE_VERSION).toBe('0.1.2')

    const server = createShopNexServer({
      config: loadConfigFromEnv(
        {
          SHOPNEX_URL: '${user_config.shopnex_url}',
          SHOPNEX_API_KEY: '${user_config.shopnex_api_key}',
        },
        { allowMissingApiKey: true },
      ),
    })
    const memClient = new Client({ name: 'shopnex-prompt-test', version: '0.1.2' })
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
    await Promise.all([server.connect(serverTransport), memClient.connect(clientTransport)])

    try {
      const listedPrompts = await memClient.listPrompts()
      expect(listedPrompts.prompts.map((p) => p.name)).toEqual([
        'daily-order-and-inventory-audit',
        'flag-low-stock-skus',
      ])

      const auditPrompt = await memClient.getPrompt({
        name: 'daily-order-and-inventory-audit',
        arguments: { days: '14', timezone: 'Europe/Berlin' },
      })
      const auditText =
        auditPrompt.messages[0]?.content.type === 'text' ? auditPrompt.messages[0].content.text : ''
      expect(auditText).toContain('shop_analytics')
      expect(auditText).toContain('Europe/Berlin')

      const lowStockPrompt = await memClient.getPrompt({
        name: 'flag-low-stock-skus',
        arguments: { threshold: '8', search: 'linen' },
      })
      const lowStockText =
        lowStockPrompt.messages[0]?.content.type === 'text' ? lowStockPrompt.messages[0].content.text : ''
      expect(lowStockText).toContain('inventoryQuantity < 8')
      expect(lowStockText).toContain('search="linen"')

      await expect(
        memClient.getPrompt({
          name: 'flag-low-stock-skus',
          arguments: { threshold: '-5' },
        }),
      ).rejects.toThrow(/threshold/i)

      await expect(
        memClient.getPrompt({
          name: 'unknown-prompt',
          arguments: {},
        }),
      ).rejects.toThrow(/Unknown prompt/i)
    } finally {
      await memClient.close()
      await server.close()
    }

    const cliEntry = resolve(process.cwd(), 'dist', 'cli.js')
    const stdioTransport = new StdioClientTransport({
      command: process.execPath,
      args: [cliEntry],
      env: {
        ...(process.env as Record<string, string>),
        SHOPNEX_URL: '${user_config.shopnex_url}',
        SHOPNEX_API_KEY: '${user_config.shopnex_api_key}',
      },
      stderr: 'pipe',
    })
    const stdioClient = new Client({ name: 'shopnex-stdio-prompt-test', version: '0.1.2' })
    await stdioClient.connect(stdioTransport)
    try {
      const stdioPrompts = await stdioClient.listPrompts()
      expect(stdioPrompts.prompts.map((p) => p.name)).toEqual([
        'daily-order-and-inventory-audit',
        'flag-low-stock-skus',
      ])
      const stdioAudit = await stdioClient.getPrompt({ name: 'daily-order-and-inventory-audit' })
      expect(stdioAudit.messages).toHaveLength(1)
    } finally {
      await stdioClient.close()
    }
  })
})

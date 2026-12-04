# shopnex-mcp

[![Official MCP Registry](https://img.shields.io/badge/MCP_Registry-io.github.khoap1220--hue%2Fshopnex--mcp-0f766e?logo=anthropic&logoColor=white)](https://registry.modelcontextprotocol.io/v0.1/servers/io.github.khoap1220-hue%2Fshopnex-mcp/versions/latest)
[![khoap1220-hue/shopnex-mcp MCP server](https://glama.ai/mcp/servers/khoap1220-hue/shopnex-mcp/badges/score.svg)](https://glama.ai/mcp/servers/@khoap1220-hue/shopnex-mcp)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Secured with mcp-tool-guard](https://img.shields.io/badge/Secured_with-mcp--tool--guard-16a34a?logo=shield&logoColor=white)](https://github.com/khoap1220-hue/mcp-tool-guard)
[![MCPRush Grade-A](https://img.shields.io/badge/MCPRush-Grade--A%20Profile-2563eb)](https://mcprush.com/khoap1220-hue)

Model Context Protocol (MCP) server for [ShopNex](https://github.com/shopnex-ai/shopnex) stores. Connect Claude Desktop, Cursor, Cline / VS Code, Windsurf, or n8n to your ShopNex Admin REST API (`/api/v1/admin/*`) using a scoped `sk_…` API token.

Built on the official `@modelcontextprotocol/sdk` stdio transport with JSON Schema 2020-12 validated tool definitions, pagination from day one, dashboard analytics, preview-first inventory writes, and an optional read-only lock (`SHOPNEX_READ_ONLY=1`).

---

## Features

- **Official MCP SDK transport**: Uses `@modelcontextprotocol/sdk` (`Server` + `StdioServerTransport`) with zero hand-rolled framing and zero `stdout` log pollution.
- **JSON Schema 2020-12 & Anthropic API verified**: Every tool's `inputSchema` is validated in CI with `Ajv2020` (`strict: true`) and checked against Anthropic's strict tool-use schema rules.
- **ShopNex `/api/v1/admin/*` native contract**: Authenticates via `Authorization: Bearer sk_…`, maps pagination to `?limit=&offset=`, preserves exact integer-cent money amounts (`priceCents`, `totalCents`, `salesCents`), and surfaces missing `read_*` / `write_*` token scopes clearly on HTTP `403`.
- **Safe-by-default writes**: `update_product_inventory` defaults to `confirm: false` (dry-run diff preview) before mutating live variant stock, and `SHOPNEX_READ_ONLY=1` removes write tools completely.

---

## Tools

| Tool | Method & ShopNex Endpoint | Required Scope | Description |
| :--- | :--- | :--- | :--- |
| `list_products` | `GET /api/v1/admin/products` | `read_products` | Paginated catalog listing (`limit`, `page` / `offset`, `search`, `customField`). |
| `get_product` | `GET /api/v1/admin/products/{id}` | `read_products` | Full product details including options, variant UUIDs, SKUs, `priceCents`, and stock. |
| `update_product_inventory` | `PATCH /api/v1/admin/variants/{variantId}` | `write_products` | Updates variant `inventoryQuantity` (and optional `priceCents` / `sku`) with `confirm` preview gate. Hidden when `SHOPNEX_READ_ONLY=1`. |
| `list_orders` | `GET /api/v1/admin/orders` | `read_orders` | Paginated orders with `financialStatus`, `fulfillmentStatus`, `cancelled`, `customerId`, and `search` (`#1001`, email, name). |
| `list_customers` | `GET /api/v1/admin/customers` | `read_customers` | Paginated customer directory with `search` across email, name, and phone. |
| `shop_analytics` | `GET /api/v1/admin/analytics/overview` + `/admin/shop` | `read_orders` | Store sales, order count, AOV, returning customer rate vs. prior period, daily series, top 5 products, and unfulfilled/unpaid queues (`days`, IANA `timezone`). |

---

## 1-Step Token Setup

In your ShopNex Admin (**Settings → API tokens**), create a token (`sk_…`) with the scopes you want the assistant to have:

| Mode | Recommended Scopes (`Settings → API tokens`) |
| :--- | :--- |
| **Read + Inventory updates** | `write_products`, `read_orders`, `read_customers` (`write_*` automatically includes `read_*`) |
| **Read-only (`SHOPNEX_READ_ONLY=1`)** | `read_products`, `read_orders`, `read_customers` |

### Environment Variables

| Variable | Required | Default | Description |
| :--- | :--- | :--- | :--- |
| `SHOPNEX_URL` | Yes | — | Base URL of your ShopNex store (e.g. `https://shop.example.com` or `http://localhost:3000`). |
| `SHOPNEX_API_KEY` | Yes | — | Secret API token (`sk_…`) from **Settings → API tokens**. |
| `SHOPNEX_READ_ONLY` | No | `0` | Set to `1` or `true` to hide and block all write tools. |
| `SHOPNEX_TIMEOUT_MS` | No | `15000` | Per-request HTTP timeout in milliseconds (`1000`–`120000`). |

---

## 1-Click Install & Client Configuration

> **1-Click Claude Desktop Bundle (`.mcpb`):** Download [`shopnex-mcp.mcpb`](https://github.com/khoap1220-hue/shopnex-mcp/releases/latest/download/shopnex-mcp.mcpb) and double-click to install in Claude Desktop, or use zero-install `npx` below.

### Claude Desktop (`claude_desktop_config.json`)

```json
{
  "mcpServers": {
    "shopnex": {
      "command": "npx",
      "args": ["-y", "https://github.com/khoap1220-hue/shopnex-mcp/releases/latest/download/khoaphan1220-shopnex-mcp-0.1.2.tgz"],
      "env": {
        "SHOPNEX_URL": "https://shop.example.com",
        "SHOPNEX_API_KEY": "sk_your_token_here"
      }
    }
  }
}
```

### Cursor (`.cursor/mcp.json`)

```json
{
  "mcpServers": {
    "shopnex": {
      "command": "npx",
      "args": ["-y", "https://github.com/khoap1220-hue/shopnex-mcp/releases/latest/download/khoaphan1220-shopnex-mcp-0.1.2.tgz"],
      "env": {
        "SHOPNEX_URL": "https://shop.example.com",
        "SHOPNEX_API_KEY": "sk_your_token_here"
      }
    }
  }
}
```

### Cline / VS Code (`.vscode/mcp.json`)

```json
{
  "servers": {
    "shopnex": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "https://github.com/khoap1220-hue/shopnex-mcp/releases/latest/download/khoaphan1220-shopnex-mcp-0.1.2.tgz"],
      "env": {
        "SHOPNEX_URL": "https://shop.example.com",
        "SHOPNEX_API_KEY": "sk_your_token_here"
      }
    }
  }
}
```

### Windsurf (`~/.codeium/windsurf/mcp_config.json`)

```json
{
  "mcpServers": {
    "shopnex": {
      "command": "npx",
      "args": ["-y", "https://github.com/khoap1220-hue/shopnex-mcp/releases/latest/download/khoaphan1220-shopnex-mcp-0.1.2.tgz"],
      "env": {
        "SHOPNEX_URL": "https://shop.example.com",
        "SHOPNEX_API_KEY": "sk_your_token_here"
      }
    }
  }
}
```

### n8n (MCP Client Tool Node — Command-line / Stdio)

| Field | Value |
| :--- | :--- |
| **Connection Type** | `Command Line (STDIO)` |
| **Command** | `npx` |
| **Arguments** | `-y github:khoap1220-hue/shopnex-mcp` |
| **Environment** | `SHOPNEX_URL=https://shop.example.com,SHOPNEX_API_KEY=sk_your_token_here` |

---

## Development & Verification

Requires **Node.js >= 20**.

```bash
npm install
npm run lint
npm run typecheck
npm run build
npm test
```

## License

MIT © 2026 [Khoa Phan](https://khoaphan.dev/services/?ref=gh-shopnex-mcp)

---

## Custom Enterprise MCP & Webhook Engineering
Need a production-hardened MCP server (OAuth 2.1, tenant scoping, annotation mutation guards, Official Registry `server.json` + Glama Grade-A) or replay-safe Stripe/HubSpot/n8n webhook integration?
- **48h Fixed Starter Slice:** $145 via 0%-fee [Contra Escrow](https://contra.com/khoa_phan_abmwtndn) (100% async — written spec, tested GitHub PR & 2-min walkthrough)
- **Portfolio & Services:** [khoaphan.dev/services](https://khoaphan.dev/services/?ref=mcp-readme)

---

## Related Open-Source MCP & A2A Security Suite

| Project | Focus & Verification |
| :--- | :--- |
| [**`mcp-tool-guard` & `a2a-card-guard`**](https://github.com/khoap1220-hue/mcp-tool-guard) | Zero-dep MCP & A2A v1.0 security guard, 11-CVE multi-lang SCA, RFC 8785 JCS/JWKS verifier & GitHub Action (*Featured in `awesome-a2a`*) |
| [**`caido-mcp`**](https://github.com/khoap1220-hue/caido-mcp) · [**`anythingllm-mcp`**](https://github.com/khoap1220-hue/anythingllm-mcp) | Official Anthropic MCP Registry servers for Caido AppSec HTTPQL traffic/findings & AnythingLLM RAG workspaces with fail-closed ACLs |
| [**`blender-mcp-suite`**](https://github.com/khoap1220-hue/blender-mcp-suite) · [**`shopnex-mcp`**](https://github.com/khoap1220-hue/shopnex-mcp) | Official Anthropic MCP Registry servers for 21-tool Blender 4.1+ 3D automation (zero-zombie Job Objects) & ShopNex e-commerce operations |
| [**`wakatime-mcp`**](https://github.com/khoap1220-hue/wakatime-mcp) · [**`trefle-mcp`**](https://github.com/khoap1220-hue/trefle-mcp) | Read-only Official Anthropic MCP Registry servers for WakaTime developer productivity telemetry & Trefle botanical species data |
| [**`khoaphan.dev`**](https://khoaphan.dev/?ref=gh-shopnex-mcp) | Architecture notes, live Ed25519-signed A2A `v1.0.1` node & custom MCP engineering sprints (`100%` written async, zero live meetings) |

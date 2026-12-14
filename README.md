# `@useflowapi/mcp`

Official stdio [Model Context Protocol (MCP)](https://modelcontextprotocol.io) server for **[UseFlowAPI](https://useflowapi.com)** — generate AI images and videos across **26+ live models** with one API key, flat USD pricing, `$0` test keys, and **100% automatic refunds** on failed or timed-out jobs.

- Live pricing & specs: <https://useflowapi.com/pricing>
- Zero-install Remote HTTP MCP: <https://useflowapi.com/mcp>
- API docs & OpenAPI 3.1: <https://useflowapi.com/docs/quickstart>
- Source & issues: <https://github.com/opusnewbee-pixel/useflowapi-mcp>

## Glama MCP Directory

Browse tools, inspect the quality score, or test the remote endpoint on [Glama MCP](https://glama.ai/mcp/connectors/io.github.opusnewbee-pixel/flowapi).

[![UseFlowAPI MCP connector](https://glama.ai/mcp/connectors/io.github.opusnewbee-pixel/flowapi/badges/score.svg)](https://glama.ai/mcp/connectors/io.github.opusnewbee-pixel/flowapi)

## Quick Start (`npx -y @useflowapi/mcp`)

Set `USEFLOWAPI_API_KEY` to a `$0` test key (`flow_sk_test_…`) or a live key (`flow_sk_live_…`) from <https://useflowapi.com/console/apikeys>. Optionally override `USEFLOWAPI_BASE_URL` (defaults to `https://useflowapi.com`).

### Claude Desktop (`claude_desktop_config.json`)

```json
{
  "mcpServers": {
    "useflowapi": {
      "command": "npx",
      "args": ["-y", "@useflowapi/mcp"],
      "env": {
        "USEFLOWAPI_API_KEY": "flow_sk_test_...",
        "USEFLOWAPI_BASE_URL": "https://useflowapi.com"
      }
    }
  }
}
```

### Cursor (`.cursor/mcp.json`)

```json
{
  "mcpServers": {
    "useflowapi": {
      "command": "npx",
      "args": ["-y", "@useflowapi/mcp"],
      "env": {
        "USEFLOWAPI_API_KEY": "flow_sk_test_..."
      }
    }
  }
}
```

### Windsurf (`~/.codeium/windsurf/mcp_config.json`)

```json
{
  "mcpServers": {
    "useflowapi": {
      "command": "npx",
      "args": ["-y", "@useflowapi/mcp"],
      "env": {
        "USEFLOWAPI_API_KEY": "flow_sk_test_..."
      }
    }
  }
}
```

## Available MCP Tools

| Tool               | Endpoint                               | Description                                                                                                   |
| ------------------ | -------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `list_models`      | `GET /v1/models`                       | List active image and video models with flat USD rates + transparent Watchlist aliases (no API key required). |
| `generate_image`   | `POST /v1/generations` + long-poll     | Generate 1–4 images (`text` or `image` mode) and poll until completion.                                       |
| `generate_video`   | `POST /v1/generations` + long-poll     | Generate video clips (`text`, `image`, or `reference` mode) and poll until completion.                        |
| `get_job_status`   | `GET /v1/jobs/{id}` / `/status?wait=N` | Fetch job status, result file URLs, USD cost, refund flag, or error.                                          |
| `quote_generation` | `POST /v1/quotes`                      | Free dry-run parameter check and exact USD price calculation.                                                 |

## Transparent Watchlist Alias Routing

Agents and developers frequently test next-generation model names before general availability. `@useflowapi/mcp` supports explicit Watchlist aliases that route to the closest live production model and **always** declare `routing.watchlist_alias` and `routing.live_model` honestly in the response (never fabricating an unlaunched model):

| Watchlist Alias | Live Model Executed                | Type  |
| --------------- | ---------------------------------- | ----- |
| `flux-4`        | `black-forest-labs/flux-3.1-image` | Image |
| `seedance-3`    | `bytedance/seedance-2.5`           | Video |
| `kling-5`       | `kling/kling-4.0`                  | Video |
| `minimax-h4`    | `minimax/minimax-h3`               | Video |

## Supported Live Models (26 Models)

Full live catalog and specs are always available at <https://useflowapi.com/pricing> and `GET https://useflowapi.com/v1/models`.

### Image Models

| Model               | Model ID                                | Flat USD Rate                    |
| ------------------- | --------------------------------------- | -------------------------------- |
| GPT Image 2.6 Flare | `openai/gpt-image-2.6-flare`            | `$0.017` / image (1K)            |
| Nano Banana 3       | `google/nano-banana-3`                  | `$0.024`–`$0.04` / image (1K–8K) |
| Nano Banana 2.1     | `google/nano-banana-2.1`                | `$0.024` / image (1K)            |
| Seedream 5.0 Flash  | `bytedance/seedream-5.0-flash`          | `$0.026` / image (1K/2K)         |
| Seedream 5.5        | `bytedance/seedream-5.5`                | `$0.0288` / image (1K)           |
| FLUX 3.1 Image Fast | `black-forest-labs/flux-3.1-image-fast` | `$0.03` / image (1K)             |
| Nano Banana Pro     | `google/nano-banana-pro`                | `$0.04`–`$0.06` / image (1K–4K)  |
| FLUX.2 Pro          | `black-forest-labs/flux-2-pro`          | `$0.048` / image (1MP)           |
| FLUX 3.1 Image      | `black-forest-labs/flux-3.1-image`      | `$0.06` / image (1K)             |
| Seedream 5.0 Pro    | `bytedance/seedream-5.0-pro`            | `$0.07` / image (1K)             |

### Video Models

| Model                  | Model ID                                | Flat USD Rate                 |
| ---------------------- | --------------------------------------- | ----------------------------- |
| Veo 3.1 Lite           | `google/veo-3.1-lite`                   | `$0.0188/s` (720p·audio, 8s)  |
| Grok Imagine Video 1.5 | `xai/grok-imagine-video-1.5`            | `$0.024/s` (480p)             |
| MiniMax H3             | `minimax/minimax-h3`                    | `$0.031032/s` (768p)          |
| HappyWan               | `alibaba/happywan`                      | `$0.06/s` (480p)              |
| HappyWan Prime         | `alibaba/happywan-prime`                | `$0.09/s` (480p)              |
| Seedance 2.5 Flash     | `bytedance/seedance-2.5-flash`          | `$0.12/s` (480p)              |
| Wan 3.0                | `alibaba/wan-3.0`                       | `$0.131504/s` (720p)          |
| Seedance 2.0           | `bytedance/seedance-2.0`                | `$0.132/s` (480p)             |
| Kling 3.0              | `kling/kling-3.0`                       | `$0.1344/s` (720p·silent)     |
| Kling 4.0 Flash        | `kling/kling-4.0-flash`                 | `$0.1404/s` (720p·audio)      |
| Seedance 2.5           | `bytedance/seedance-2.5`                | `$0.156/s` (480p)             |
| Kling 4.0              | `kling/kling-4.0`                       | `$0.157/s` (720p·audio)       |
| MAGI-2                 | `sand-ai/magi-2`                        | `$0.16/s` (standard)          |
| Veo 3.1 Fast           | `google/veo-3.1-fast`                   | `$0.1875/s` (1080p·audio, 8s) |
| FLUX 3.1 Video Fast    | `black-forest-labs/flux-3.1-video-fast` | `$0.20/s` (720p·audio)        |
| FLUX 3.1 Video         | `black-forest-labs/flux-3.1-video`      | `$0.24/s` (720p·audio)        |

## Development

```bash
npm install
npm run build
npm test
```

## License

MIT

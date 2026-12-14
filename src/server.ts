import { randomUUID } from 'node:crypto';
import { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';

import {
  BUILTIN_MODELS,
  defaultDurationForModel,
  getBuiltinModel,
  resolveModelAlias,
  WATCHLIST_ALIASES,
  type ResolvedModelRouting,
} from './catalog.js';
import {
  MAX_LONG_POLL_SECONDS,
  resolveApiKeyFromEnv,
  resolveBaseUrlFromEnv,
  UseFlowApiClient,
  type GenerationRequestBody,
  type UseFlowApiClientOptions,
  type UseFlowApiResult,
} from './client.js';

export const MCP_SERVER_NAME = '@useflowapi/mcp';
export const MCP_SERVER_VERSION = '0.1.0';
export const DEFAULT_GENERATE_WAIT_SECONDS = 40;
export const MAX_GENERATE_WAIT_SECONDS = 120;

const TERMINAL_STATUSES = new Set(['succeeded', 'failed', 'cancelled']);

export const MCP_TOOL_NAMES = [
  'list_models',
  'generate_image',
  'generate_video',
  'get_job_status',
  'quote_generation',
] as const;

export type McpToolName = (typeof MCP_TOOL_NAMES)[number];

export interface UseFlowApiMcpServerOptions extends UseFlowApiClientOptions {
  /** Override clock for deterministic tests. */
  now?: () => number;
  /** Override sleep between poll iterations for deterministic tests. */
  sleep?: (ms: number) => Promise<void>;
  /** Default total wait budget (seconds) for generation tools. Defaults to 40. */
  defaultWaitSeconds?: number;
}

const referenceSchema = z
  .object({
    role: z
      .string()
      .max(64)
      .optional()
      .describe(
        'Reference role: "reference_image", "first_frame", "last_frame", "reference_video", or "reference_audio".'
      ),
    url: z.url().max(2048).optional(),
    file_id: z.string().max(128).optional(),
  })
  .strict();

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object'
    ? (value as Record<string, unknown>)
    : {};
}

function toToolResult(
  res: UseFlowApiResult<Record<string, unknown>>,
  extra?: Record<string, unknown>
) {
  const payload: Record<string, unknown> = extra
    ? { ...res.data, ...extra }
    : { ...res.data };
  return {
    isError: !res.ok,
    content: [
      { type: 'text' as const, text: JSON.stringify(payload, null, 2) },
    ],
    structuredContent: payload,
  };
}

function routingMetadata(routing: ResolvedModelRouting) {
  if (!routing.is_watchlist_alias) {
    return {
      requested_model: routing.requested_model,
      live_model: routing.live_model,
      status: routing.status,
    };
  }
  return {
    watchlist_alias: routing.watchlist_alias,
    requested_model: routing.requested_model,
    live_model: routing.live_model,
    status: routing.status,
    note: routing.note,
  };
}

export function createUseFlowApiMcpServer(
  options: UseFlowApiMcpServerOptions = {}
) {
  const apiKey = options.apiKey ?? resolveApiKeyFromEnv();
  const baseUrl = options.baseUrl ?? resolveBaseUrlFromEnv();
  const client = new UseFlowApiClient({
    apiKey,
    baseUrl,
    fetch: options.fetch,
    userAgent: options.userAgent,
  });

  const now = options.now ?? Date.now;
  const sleep =
    options.sleep ??
    ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const defaultWait =
    options.defaultWaitSeconds ?? DEFAULT_GENERATE_WAIT_SECONDS;

  async function submitAndPoll(
    rawModel: string,
    bodyWithoutModel: Omit<GenerationRequestBody, 'model'>,
    opts: { idempotencyKey?: string; waitSeconds?: number }
  ) {
    const routing = resolveModelAlias(rawModel);
    const idem = opts.idempotencyKey ?? `mcp_${randomUUID().replace(/-/g, '')}`;
    const submitted = await client.createGeneration(
      {
        model: routing.live_model,
        ...bodyWithoutModel,
      },
      idem
    );

    const submittedData = asRecord(submitted.data);
    if (!submitted.ok || typeof submittedData.id !== 'string') {
      return toToolResult(submitted, {
        routing: routingMetadata(routing),
      });
    }

    const jobId = submittedData.id;
    let latest: UseFlowApiResult<Record<string, unknown>> = submitted;
    const budgetMs = Math.round((opts.waitSeconds ?? defaultWait) * 1000);
    const deadline = now() + budgetMs;

    while (
      !TERMINAL_STATUSES.has(String(asRecord(latest.data).status)) &&
      now() < deadline
    ) {
      const remainingSec = Math.max(
        1,
        Math.min(MAX_LONG_POLL_SECONDS, Math.ceil((deadline - now()) / 1000))
      );
      const beforePoll = now();
      const next = await client.waitJobStatus(jobId, remainingSec);
      if (!next.ok) {
        return toToolResult(
          { ok: true, status: latest.status, data: asRecord(latest.data) },
          {
            job_id: jobId,
            idempotency_key: idem,
            routing: routingMetadata(routing),
            note: `Job ${jobId} was accepted, but status polling returned HTTP ${next.status}. Call get_job_status with job_id "${jobId}" to continue.`,
          }
        );
      }
      latest = next;
      if (TERMINAL_STATUSES.has(String(asRecord(latest.data).status))) break;
      if (now() - beforePoll < 100 && now() < deadline) {
        await sleep(Math.min(500, Math.max(0, deadline - now())));
      }
    }

    const latestData = asRecord(latest.data);
    const terminal = TERMINAL_STATUSES.has(String(latestData.status));
    const failed = String(latestData.status) === 'failed';
    return toToolResult(
      {
        ok: !failed,
        status: latest.status,
        data: latestData,
      },
      {
        job_id: jobId,
        idempotency_key: idem,
        routing: routingMetadata(routing),
        ...(submitted.idempotentReplayed ? { idempotent_replayed: true } : {}),
        ...(!terminal
          ? {
              note: `Still ${String(latestData.status)} after ${Math.round(budgetMs / 1000)}s. Call get_job_status with job_id "${jobId}" to continue waiting.`,
            }
          : {}),
      }
    );
  }

  const server = new McpServer(
    {
      name: MCP_SERVER_NAME,
      title: 'UseFlowAPI',
      version: MCP_SERVER_VERSION,
    },
    {
      instructions:
        `UseFlowAPI (${client.baseUrl}) provides one API key for 26+ live image and video models at flat USD prices with 100% automatic failure refunds. ` +
        'Call list_models (works without an API key) to inspect live models, flat USD rates, and transparent Watchlist aliases (flux-4, seedance-3, kling-5, minimax-h4). ' +
        'Set USEFLOWAPI_API_KEY to a flow_sk_test_ key for $0 sample testing or a flow_sk_live_ key for production.',
    }
  );

  server.registerTool(
    'list_models',
    {
      description:
        'List all active UseFlowAPI image and video models with flat USD prices, plus transparent Watchlist alias mappings (flux-4, seedance-3, kling-5, minimax-h4). Public endpoint (no API key required).',
      inputSchema: z
        .object({
          type: z
            .enum(['image', 'video'])
            .optional()
            .describe('Optional filter: "image" or "video".'),
        })
        .strict(),
      annotations: {
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ type }) => {
      const live = await client.listModels(type);
      const aliases = type
        ? WATCHLIST_ALIASES.filter((a) => a.type === type)
        : WATCHLIST_ALIASES;

      if (live.ok) {
        return toToolResult(live, {
          source: 'live_api',
          watchlist_aliases: aliases,
        });
      }

      const fallbackModels = type
        ? BUILTIN_MODELS.filter((m) => m.type === type)
        : BUILTIN_MODELS;
      return toToolResult({
        ok: true,
        status: 200,
        data: {
          object: 'list',
          source: 'builtin_catalog_fallback',
          live_api_status: live.status,
          data: fallbackModels,
          watchlist_aliases: aliases,
        },
      });
    }
  );

  server.registerTool(
    'generate_image',
    {
      description:
        'Generate 1-4 AI images via POST /v1/generations (e.g. google/nano-banana-3, black-forest-labs/flux-3.1-image, openai/gpt-image-2.6-flare, or watchlist alias flux-4 transparently routed to live flux-3.1-image). Polls up to wait_seconds.',
      inputSchema: z
        .object({
          model: z
            .string()
            .min(2)
            .max(200)
            .default('google/nano-banana-3')
            .describe(
              'Image model id (e.g. "google/nano-banana-3", "black-forest-labs/flux-3.1-image", or watchlist alias "flux-4").'
            ),
          prompt: z.string().min(1).max(10_000).describe('Image prompt.'),
          input_type: z
            .enum(['text', 'image'])
            .default('text')
            .describe(
              '"text" for text-to-image or "image" for image-to-image editing.'
            ),
          references: z
            .array(referenceSchema)
            .max(16)
            .optional()
            .describe(
              'Optional reference images when input_type="image": [{ role: "reference_image", url | file_id }].'
            ),
          resolution: z
            .string()
            .max(32)
            .optional()
            .describe(
              'Resolution tier (e.g. "1K", "2K", "4K", "8K", or "1MP").'
            ),
          aspect_ratio: z
            .string()
            .max(32)
            .optional()
            .describe('Optional aspect ratio (e.g. "1:1", "16:9", "9:16").'),
          n: z
            .number()
            .int()
            .min(1)
            .max(4)
            .default(1)
            .describe('Number of images to generate (1-4).'),
          extra_parameters: z
            .record(z.string(), z.unknown())
            .optional()
            .describe('Optional model-specific parameters (e.g. quality).'),
          idempotency_key: z
            .string()
            .min(8)
            .max(255)
            .optional()
            .describe(
              'Optional Idempotency-Key for safe retries without double charging.'
            ),
          wait_seconds: z
            .number()
            .min(0)
            .max(MAX_GENERATE_WAIT_SECONDS)
            .optional()
            .describe(
              `Seconds to long-poll for completion (0-${MAX_GENERATE_WAIT_SECONDS}, default ${DEFAULT_GENERATE_WAIT_SECONDS}).`
            ),
          webhook_url: z.url().max(2048).optional(),
        })
        .strict(),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    async ({
      model,
      prompt,
      input_type,
      references,
      resolution,
      aspect_ratio,
      n,
      extra_parameters,
      idempotency_key,
      wait_seconds,
      webhook_url,
    }) => {
      const resolvedLive = resolveModelAlias(model).live_model;
      const modelDefaults = getBuiltinModel(resolvedLive)?.defaults ?? {};
      const parameters: Record<string, unknown> = {
        ...modelDefaults,
        ...(extra_parameters ?? {}),
        n,
        ...(resolution ? { resolution } : {}),
        ...(aspect_ratio ? { aspect_ratio } : {}),
      };
      return submitAndPoll(
        model,
        {
          input: {
            type: input_type,
            prompt,
            ...(references?.length ? { references } : {}),
          },
          parameters,
          ...(webhook_url ? { webhook_url } : {}),
        },
        { idempotencyKey: idempotency_key, waitSeconds: wait_seconds }
      );
    }
  );

  server.registerTool(
    'generate_video',
    {
      description:
        'Generate an AI video via POST /v1/generations (e.g. alibaba/happywan, bytedance/seedance-2.5, black-forest-labs/flux-3.1-video, kling/kling-4.0, or watchlist aliases seedance-3 / kling-5 / minimax-h4 transparently routed to live models).',
      inputSchema: z
        .object({
          model: z
            .string()
            .min(2)
            .max(200)
            .default('alibaba/happywan')
            .describe(
              'Video model id (e.g. "alibaba/happywan", "bytedance/seedance-2.5", "kling/kling-4.0", or watchlist aliases "seedance-3", "kling-5", "minimax-h4").'
            ),
          prompt: z.string().min(1).max(10_000).describe('Video prompt.'),
          input_type: z
            .enum(['text', 'image', 'reference'])
            .default('text')
            .describe(
              '"text" (text-to-video), "image" (image-to-video with first_frame), or "reference" (reference-to-video).'
            ),
          references: z
            .array(referenceSchema)
            .max(16)
            .optional()
            .describe(
              'Reference inputs for image/reference modes: [{ role: "first_frame" | "reference_image", url | file_id }].'
            ),
          duration: z
            .number()
            .int()
            .min(1)
            .max(60)
            .optional()
            .describe(
              'Clip duration in whole seconds. When omitted, uses the model default (8s for Veo 3.1 Fast/Lite, 5s for other video models).'
            ),
          resolution: z
            .string()
            .max(32)
            .optional()
            .describe(
              'Resolution tier (e.g. "480p", "720p", "768p", "1080p").'
            ),
          aspect_ratio: z.string().max(32).optional(),
          generate_audio: z
            .boolean()
            .optional()
            .describe(
              'Enable native audio on models with audio specs (e.g. kling/kling-4.0, google/veo-3.1-lite, black-forest-labs/flux-3.1-video).'
            ),
          task_type: z
            .enum(['auto', 'reference', 'edit', 'extend'])
            .optional()
            .describe(
              'Optional workflow mode for HappyWan / HappyWan Prime models.'
            ),
          extra_parameters: z.record(z.string(), z.unknown()).optional(),
          idempotency_key: z.string().min(8).max(255).optional(),
          wait_seconds: z
            .number()
            .min(0)
            .max(MAX_GENERATE_WAIT_SECONDS)
            .optional()
            .describe(
              `Seconds to long-poll for completion (0-${MAX_GENERATE_WAIT_SECONDS}, default ${DEFAULT_GENERATE_WAIT_SECONDS}).`
            ),
          webhook_url: z.url().max(2048).optional(),
        })
        .strict(),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    async ({
      model,
      prompt,
      input_type,
      references,
      duration,
      resolution,
      aspect_ratio,
      generate_audio,
      task_type,
      extra_parameters,
      idempotency_key,
      wait_seconds,
      webhook_url,
    }) => {
      const resolvedLive = resolveModelAlias(model).live_model;
      const modelDefaults = getBuiltinModel(resolvedLive)?.defaults ?? {};
      const resolvedDuration =
        duration ?? defaultDurationForModel(resolvedLive);
      const parameters: Record<string, unknown> = {
        ...modelDefaults,
        ...(extra_parameters ?? {}),
        duration: resolvedDuration,
        ...(resolution ? { resolution } : {}),
        ...(aspect_ratio ? { aspect_ratio } : {}),
        ...(generate_audio !== undefined ? { generate_audio } : {}),
        ...(task_type ? { task_type } : {}),
      };
      return submitAndPoll(
        model,
        {
          input: {
            type: input_type,
            prompt,
            ...(references?.length ? { references } : {}),
          },
          parameters,
          ...(webhook_url ? { webhook_url } : {}),
        },
        { idempotencyKey: idempotency_key, waitSeconds: wait_seconds }
      );
    }
  );

  server.registerTool(
    'get_job_status',
    {
      description:
        'Check status, result file URLs, USD price, refund status, or error for an existing generation job. Pass wait_seconds (1-30) to long-poll GET /v1/jobs/{id}/status.',
      inputSchema: z
        .object({
          job_id: z
            .string()
            .min(1)
            .max(128)
            .describe('Job ID returned by generate_image or generate_video.'),
          wait_seconds: z
            .number()
            .min(0)
            .max(MAX_LONG_POLL_SECONDS)
            .optional()
            .describe(
              'Optional server-side long-poll duration in seconds (0-30).'
            ),
        })
        .strict(),
      annotations: {
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ job_id, wait_seconds }) => {
      const res =
        wait_seconds && wait_seconds > 0
          ? await client.waitJobStatus(job_id, wait_seconds)
          : await client.getJob(job_id);
      return toToolResult(res);
    }
  );

  server.registerTool(
    'quote_generation',
    {
      description:
        'Dry-run POST /v1/quotes to validate parameters and calculate exact USD cost before creating a job. Resolves watchlist aliases transparently.',
      inputSchema: z
        .object({
          model: z.string().min(2).max(200),
          input: z
            .object({
              type: z.enum(['text', 'image', 'reference']).optional(),
              prompt: z.string().max(10_000).optional(),
              references: z.array(referenceSchema).max(16).optional(),
            })
            .strict(),
          parameters: z.record(z.string(), z.unknown()).optional(),
        })
        .strict(),
      annotations: {
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ model, input, parameters }) => {
      const routing = resolveModelAlias(model);
      const res = await client.quote({
        model: routing.live_model,
        input,
        parameters,
      });
      return toToolResult(res, { routing: routingMetadata(routing) });
    }
  );

  return server;
}

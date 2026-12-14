/**
 * Built-in UseFlowAPI model catalog (aligned with src/modules/pricing/catalog.ts)
 * and transparent Watchlist alias routing.
 *
 * Watchlist aliases map anticipated next-generation model names (e.g. `flux-4`,
 * `seedance-3`, `kling-5`, `minimax-h4`) to the closest live production model
 * while always returning honest routing metadata — never pretending an
 * unlaunched model is live.
 */

export interface BuiltinModelPrice {
  spec: string;
  unit: 'image' | 'second';
  amount: string;
  currency: 'USD';
}

export interface BuiltinModelEntry {
  id: string;
  type: 'image' | 'video';
  vendor: string;
  display_name: string;
  defaults: Record<string, string | number | boolean>;
  /** Legal default clip duration in seconds for video models (aligned with MODEL_PARAMETER_SPECS). */
  default_duration?: number;
  prices: BuiltinModelPrice[];
}

export interface WatchlistAliasEntry {
  alias: string;
  /** Additional spellings (e.g. vendor-prefixed) folded into the same alias. */
  accepted_names: readonly string[];
  type: 'image' | 'video';
  live_model: string;
  reason: string;
}

export interface ResolvedModelRouting {
  requested_model: string;
  live_model: string;
  is_watchlist_alias: boolean;
  watchlist_alias?: string;
  status: 'direct' | 'routed_to_live_model';
  note?: string;
}

export const BUILTIN_MODELS: readonly BuiltinModelEntry[] = [
  // --- Image (10 live models) ---
  {
    id: 'openai/gpt-image-2.6-flare',
    type: 'image',
    vendor: 'OpenAI',
    display_name: 'GPT Image 2.6 Flare',
    defaults: { resolution: '1K' },
    prices: [{ spec: '1K', unit: 'image', amount: '0.017', currency: 'USD' }],
  },
  {
    id: 'google/nano-banana-3',
    type: 'image',
    vendor: 'Google',
    display_name: 'Nano Banana 3',
    defaults: { resolution: '1K' },
    prices: [
      { spec: '1K', unit: 'image', amount: '0.024', currency: 'USD' },
      { spec: '2K', unit: 'image', amount: '0.028', currency: 'USD' },
      { spec: '4K', unit: 'image', amount: '0.036', currency: 'USD' },
      { spec: '8K', unit: 'image', amount: '0.04', currency: 'USD' },
    ],
  },
  {
    id: 'google/nano-banana-2.1',
    type: 'image',
    vendor: 'Google',
    display_name: 'Nano Banana 2.1',
    defaults: { resolution: '1K' },
    prices: [{ spec: '1K', unit: 'image', amount: '0.024', currency: 'USD' }],
  },
  {
    id: 'bytedance/seedream-5.0-flash',
    type: 'image',
    vendor: 'ByteDance',
    display_name: 'Seedream 5.0 Flash',
    defaults: { resolution: '2K' },
    prices: [
      { spec: '1K/2K', unit: 'image', amount: '0.026', currency: 'USD' },
    ],
  },
  {
    id: 'bytedance/seedream-5.5',
    type: 'image',
    vendor: 'ByteDance',
    display_name: 'Seedream 5.5',
    defaults: { resolution: '1K' },
    prices: [{ spec: '1K', unit: 'image', amount: '0.0288', currency: 'USD' }],
  },
  {
    id: 'black-forest-labs/flux-3.1-image-fast',
    type: 'image',
    vendor: 'Black Forest Labs',
    display_name: 'FLUX 3.1 Image Fast',
    defaults: { resolution: '1K' },
    prices: [{ spec: '1K', unit: 'image', amount: '0.03', currency: 'USD' }],
  },
  {
    id: 'google/nano-banana-pro',
    type: 'image',
    vendor: 'Google',
    display_name: 'Nano Banana Pro',
    defaults: { resolution: '1K' },
    prices: [
      { spec: '1K/2K', unit: 'image', amount: '0.04', currency: 'USD' },
      { spec: '4K', unit: 'image', amount: '0.06', currency: 'USD' },
    ],
  },
  {
    id: 'black-forest-labs/flux-2-pro',
    type: 'image',
    vendor: 'Black Forest Labs',
    display_name: 'FLUX.2 Pro',
    defaults: { resolution: '1MP' },
    prices: [{ spec: '1MP', unit: 'image', amount: '0.048', currency: 'USD' }],
  },
  {
    id: 'black-forest-labs/flux-3.1-image',
    type: 'image',
    vendor: 'Black Forest Labs',
    display_name: 'FLUX 3.1 Image',
    defaults: { resolution: '1K' },
    prices: [{ spec: '1K', unit: 'image', amount: '0.06', currency: 'USD' }],
  },
  {
    id: 'bytedance/seedream-5.0-pro',
    type: 'image',
    vendor: 'ByteDance',
    display_name: 'Seedream 5.0 Pro',
    defaults: { resolution: '1K' },
    prices: [{ spec: '1K', unit: 'image', amount: '0.07', currency: 'USD' }],
  },

  // --- Video (16 live models) ---
  {
    id: 'google/veo-3.1-lite',
    type: 'video',
    vendor: 'Google',
    display_name: 'Veo 3.1 Lite',
    defaults: { resolution: '720p', generate_audio: true },
    default_duration: 8,
    prices: [
      { spec: '720p·audio', unit: 'second', amount: '0.0188', currency: 'USD' },
    ],
  },
  {
    id: 'xai/grok-imagine-video-1.5',
    type: 'video',
    vendor: 'xAI',
    display_name: 'Grok Imagine Video 1.5',
    defaults: { resolution: '480p' },
    default_duration: 5,
    prices: [
      { spec: '480p', unit: 'second', amount: '0.024', currency: 'USD' },
    ],
  },
  {
    id: 'minimax/minimax-h3',
    type: 'video',
    vendor: 'MiniMax',
    display_name: 'MiniMax H3',
    defaults: { resolution: '768p' },
    default_duration: 5,
    prices: [
      { spec: '768p', unit: 'second', amount: '0.031032', currency: 'USD' },
    ],
  },
  {
    id: 'alibaba/happywan',
    type: 'video',
    vendor: 'Alibaba',
    display_name: 'HappyWan',
    defaults: { resolution: '480p' },
    default_duration: 5,
    prices: [{ spec: '480p', unit: 'second', amount: '0.06', currency: 'USD' }],
  },
  {
    id: 'alibaba/happywan-prime',
    type: 'video',
    vendor: 'Alibaba',
    display_name: 'HappyWan Prime',
    defaults: { resolution: '480p' },
    default_duration: 5,
    prices: [{ spec: '480p', unit: 'second', amount: '0.09', currency: 'USD' }],
  },
  {
    id: 'bytedance/seedance-2.5-flash',
    type: 'video',
    vendor: 'ByteDance',
    display_name: 'Seedance 2.5 Flash',
    defaults: { resolution: '480p' },
    default_duration: 5,
    prices: [{ spec: '480p', unit: 'second', amount: '0.12', currency: 'USD' }],
  },
  {
    id: 'alibaba/wan-3.0',
    type: 'video',
    vendor: 'Alibaba',
    display_name: 'Wan 3.0',
    defaults: { resolution: '720p' },
    default_duration: 5,
    prices: [
      { spec: '720p', unit: 'second', amount: '0.131504', currency: 'USD' },
    ],
  },
  {
    id: 'bytedance/seedance-2.0',
    type: 'video',
    vendor: 'ByteDance',
    display_name: 'Seedance 2.0',
    defaults: { resolution: '480p' },
    default_duration: 5,
    prices: [
      { spec: '480p', unit: 'second', amount: '0.132', currency: 'USD' },
    ],
  },
  {
    id: 'kling/kling-3.0',
    type: 'video',
    vendor: 'Kling',
    display_name: 'Kling 3.0',
    defaults: { resolution: '720p', generate_audio: false },
    default_duration: 5,
    prices: [
      {
        spec: '720p·silent',
        unit: 'second',
        amount: '0.1344',
        currency: 'USD',
      },
    ],
  },
  {
    id: 'kling/kling-4.0-flash',
    type: 'video',
    vendor: 'Kling',
    display_name: 'Kling 4.0 Flash',
    defaults: { resolution: '720p', generate_audio: true },
    default_duration: 5,
    prices: [
      { spec: '720p·audio', unit: 'second', amount: '0.1404', currency: 'USD' },
    ],
  },
  {
    id: 'bytedance/seedance-2.5',
    type: 'video',
    vendor: 'ByteDance',
    display_name: 'Seedance 2.5',
    defaults: { resolution: '480p' },
    default_duration: 5,
    prices: [
      { spec: '480p', unit: 'second', amount: '0.156', currency: 'USD' },
    ],
  },
  {
    id: 'sand-ai/magi-2',
    type: 'video',
    vendor: 'Sand AI',
    display_name: 'MAGI-2',
    defaults: {},
    default_duration: 5,
    prices: [
      { spec: 'standard', unit: 'second', amount: '0.16', currency: 'USD' },
    ],
  },
  {
    id: 'google/veo-3.1-fast',
    type: 'video',
    vendor: 'Google',
    display_name: 'Veo 3.1 Fast',
    defaults: { resolution: '1080p', generate_audio: true },
    default_duration: 8,
    prices: [
      {
        spec: '1080p·audio',
        unit: 'second',
        amount: '0.1875',
        currency: 'USD',
      },
    ],
  },
  {
    id: 'black-forest-labs/flux-3.1-video-fast',
    type: 'video',
    vendor: 'Black Forest Labs',
    display_name: 'FLUX 3.1 Video Fast',
    defaults: { resolution: '720p', generate_audio: true },
    default_duration: 5,
    prices: [
      { spec: '720p·audio', unit: 'second', amount: '0.2', currency: 'USD' },
    ],
  },
  {
    id: 'black-forest-labs/flux-3.1-video',
    type: 'video',
    vendor: 'Black Forest Labs',
    display_name: 'FLUX 3.1 Video',
    defaults: { resolution: '720p', generate_audio: true },
    default_duration: 5,
    prices: [
      { spec: '720p·audio', unit: 'second', amount: '0.24', currency: 'USD' },
    ],
  },
  {
    id: 'kling/kling-4.0',
    type: 'video',
    vendor: 'Kling',
    display_name: 'Kling 4.0',
    defaults: { resolution: '720p', generate_audio: true },
    default_duration: 5,
    prices: [
      { spec: '720p·audio', unit: 'second', amount: '0.157', currency: 'USD' },
    ],
  },
];

export const WATCHLIST_ALIASES: readonly WatchlistAliasEntry[] = [
  {
    alias: 'flux-4',
    accepted_names: ['flux-4', 'black-forest-labs/flux-4', 'bfl/flux-4'],
    type: 'image',
    live_model: 'black-forest-labs/flux-3.1-image',
    reason:
      'FLUX 4 is on the UseFlowAPI release watchlist and not yet live; transparently routed to flagship live model black-forest-labs/flux-3.1-image.',
  },
  {
    alias: 'seedance-3',
    accepted_names: ['seedance-3', 'bytedance/seedance-3'],
    type: 'video',
    live_model: 'bytedance/seedance-2.5',
    reason:
      'Seedance 3 is on the UseFlowAPI release watchlist and not yet live; transparently routed to flagship live model bytedance/seedance-2.5.',
  },
  {
    alias: 'kling-5',
    accepted_names: ['kling-5', 'kling/kling-5', 'klingai/kling-5'],
    type: 'video',
    live_model: 'kling/kling-4.0',
    reason:
      'Kling 5 is on the UseFlowAPI release watchlist and not yet live; transparently routed to flagship live model kling/kling-4.0.',
  },
  {
    alias: 'minimax-h4',
    accepted_names: ['minimax-h4', 'minimax/minimax-h4'],
    type: 'video',
    live_model: 'minimax/minimax-h3',
    reason:
      'MiniMax H4 is on the UseFlowAPI release watchlist and not yet live; transparently routed to live model minimax/minimax-h3.',
  },
];

const ALIAS_LOOKUP = new Map<string, WatchlistAliasEntry>();
for (const entry of WATCHLIST_ALIASES) {
  for (const name of entry.accepted_names) {
    ALIAS_LOOKUP.set(name.toLowerCase(), entry);
  }
}

const LIVE_SHORT_LOOKUP = new Map<string, string>();
const BUILTIN_BY_ID = new Map<string, BuiltinModelEntry>();
for (const model of BUILTIN_MODELS) {
  BUILTIN_BY_ID.set(model.id.toLowerCase(), model);
  const shortName = model.id.split('/')[1];
  if (shortName) {
    LIVE_SHORT_LOOKUP.set(shortName.toLowerCase(), model.id);
  }
}

/** Look up a built-in catalog entry by canonical or watchlist-resolved model ID. */
export function getBuiltinModel(
  modelId: string
): BuiltinModelEntry | undefined {
  return BUILTIN_BY_ID.get(modelId.trim().toLowerCase());
}

/**
 * Legal default clip duration for a video model (aligned with UseFlowAPI
 * `MODEL_PARAMETER_SPECS` and `FLOW_CATALOG` — e.g. 8s for Veo 3.1 Fast/Lite,
 * 5s for all other video models).
 */
export function defaultDurationForModel(modelId: string): number {
  const resolved = resolveModelAlias(modelId).live_model;
  return getBuiltinModel(resolved)?.default_duration ?? 5;
}

/** Default `parameters` block for a model (defaults + legal duration for video). */
export function defaultParametersForModel(
  modelId: string
): Record<string, string | number | boolean> {
  const resolved = resolveModelAlias(modelId).live_model;
  const entry = getBuiltinModel(resolved);
  if (!entry) return {};
  return entry.type === 'video'
    ? { ...entry.defaults, duration: entry.default_duration ?? 5 }
    : { ...entry.defaults };
}

/**
 * Resolve a caller-provided model identifier into a live UseFlowAPI model ID.
 * If the identifier is a Watchlist alias, returns transparent routing metadata
 * with `is_watchlist_alias: true` and the actual `live_model` executed.
 */
export function resolveModelAlias(rawModel: string): ResolvedModelRouting {
  const trimmed = rawModel.trim();
  const key = trimmed.toLowerCase();
  const aliasEntry = ALIAS_LOOKUP.get(key);
  if (aliasEntry) {
    return {
      requested_model: trimmed,
      live_model: aliasEntry.live_model,
      is_watchlist_alias: true,
      watchlist_alias: aliasEntry.alias,
      status: 'routed_to_live_model',
      note: aliasEntry.reason,
    };
  }

  const expanded = !trimmed.includes('/')
    ? LIVE_SHORT_LOOKUP.get(key)
    : undefined;
  return {
    requested_model: trimmed,
    live_model: expanded ?? trimmed,
    is_watchlist_alias: false,
    status: 'direct',
  };
}

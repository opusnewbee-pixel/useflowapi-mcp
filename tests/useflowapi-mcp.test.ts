import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Client } from '@modelcontextprotocol/client';
import { InMemoryTransport } from '@modelcontextprotocol/server';

import {
  BUILTIN_MODELS,
  createUseFlowApiMcpServer,
  resolveModelAlias,
  WATCHLIST_ALIASES,
} from '../src/index.js';

function jsonResponse(
  body: unknown,
  status = 200,
  headers: Record<string, string> = {}
) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

async function connectPair(
  options: Parameters<typeof createUseFlowApiMcpServer>[0]
) {
  const server = createUseFlowApiMcpServer(options);
  const client = new Client({ name: 'test-client', version: '1.0.0' });
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair();
  await Promise.all([
    server.connect(serverTransport),
    client.connect(clientTransport),
  ]);
  return {
    client,
    close: async () => {
      await client.close();
      await server.close();
    },
  };
}

test('resolveModelAlias maps watchlist aliases transparently and preserves live IDs', () => {
  const expected: Array<[string, string, string]> = [
    ['flux-4', 'flux-4', 'black-forest-labs/flux-3.1-image'],
    ['black-forest-labs/flux-4', 'flux-4', 'black-forest-labs/flux-3.1-image'],
    ['seedance-3', 'seedance-3', 'bytedance/seedance-2.5'],
    ['kling-5', 'kling-5', 'kling/kling-4.0'],
    ['minimax-h4', 'minimax-h4', 'minimax/minimax-h3'],
  ];

  for (const [raw, alias, live] of expected) {
    const resolved = resolveModelAlias(raw);
    assert.equal(resolved.is_watchlist_alias, true);
    assert.equal(resolved.watchlist_alias, alias);
    assert.equal(resolved.live_model, live);
    assert.equal(resolved.status, 'routed_to_live_model');
    assert.ok(resolved.note && resolved.note.includes(live));
  }

  const direct = resolveModelAlias('alibaba/happywan');
  assert.equal(direct.is_watchlist_alias, false);
  assert.equal(direct.live_model, 'alibaba/happywan');
  assert.equal(direct.status, 'direct');

  assert.equal(BUILTIN_MODELS.length, 26);
  assert.equal(WATCHLIST_ALIASES.length, 4);
});

test('generate_image submits to POST /v1/generations, polls to succeeded, and exposes routing metadata', async () => {
  const calls: Array<{
    url: string;
    method: string;
    body?: any;
    auth?: string | null;
    idem?: string | null;
  }> = [];
  const mockFetch: typeof globalThis.fetch = async (input, init) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    const headers = new Headers(init?.headers);
    const body =
      typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    calls.push({
      url,
      method,
      body,
      auth: headers.get('authorization'),
      idem: headers.get('idempotency-key'),
    });

    if (method === 'POST' && url.endsWith('/v1/generations')) {
      return jsonResponse(
        {
          id: 'job_img_001',
          object: 'job',
          status: 'queued',
          model: body.model,
          price: { amount: '0.024', currency: 'USD' },
        },
        202
      );
    }
    if (method === 'GET' && url.includes('/v1/jobs/job_img_001/status?wait=')) {
      return jsonResponse({
        id: 'job_img_001',
        object: 'job',
        status: 'succeeded',
        model: 'google/nano-banana-3',
        result: {
          files: [
            {
              url: 'https://useflowapi.com/v1/files/file_out_1',
              media_type: 'image/png',
            },
          ],
        },
      });
    }
    throw new Error(`Unexpected fetch: ${method} ${url}`);
  };

  let tick = 1_000_000;
  const pair = await connectPair({
    apiKey: 'flow_sk_test_example',
    baseUrl: 'https://useflowapi.com',
    fetch: mockFetch,
    now: () => tick,
    sleep: async (ms) => {
      tick += ms;
    },
  });

  try {
    const res = await pair.client.callTool({
      name: 'generate_image',
      arguments: {
        model: 'google/nano-banana-3',
        prompt: 'Studio matte ceramic mug',
        resolution: '2K',
        n: 1,
        idempotency_key: 'test-img-idem-001',
      },
    });
    assert.equal(res.isError, false);
    const sc = res.structuredContent as Record<string, any>;
    assert.equal(sc.job_id, 'job_img_001');
    assert.equal(sc.status, 'succeeded');
    assert.equal(sc.routing.live_model, 'google/nano-banana-3');
    assert.equal(sc.routing.status, 'direct');

    assert.equal(calls.length, 2);
    assert.equal(calls[0].auth, 'Bearer flow_sk_test_example');
    assert.equal(calls[0].idem, 'test-img-idem-001');
    assert.equal(calls[0].body.model, 'google/nano-banana-3');
    assert.equal(calls[0].body.parameters.resolution, '2K');
  } finally {
    await pair.close();
  }
});

test('generate_video transparently routes watchlist alias seedance-3 to live bytedance/seedance-2.5', async () => {
  let submittedBody: any = null;
  const mockFetch: typeof globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url.endsWith('/v1/generations')) {
      submittedBody = JSON.parse(String(init?.body));
      return jsonResponse(
        {
          id: 'job_vid_alias_01',
          object: 'job',
          status: 'succeeded',
          model: submittedBody.model,
          result: {
            files: [{ url: 'https://useflowapi.com/v1/files/v1.mp4' }],
          },
        },
        202
      );
    }
    throw new Error(`Unexpected fetch: ${url}`);
  };

  const pair = await connectPair({
    apiKey: 'flow_sk_test_example',
    fetch: mockFetch,
  });
  try {
    const res = await pair.client.callTool({
      name: 'generate_video',
      arguments: {
        model: 'seedance-3',
        prompt: 'Espresso pouring in morning sun',
        input_type: 'image',
        references: [{ role: 'first_frame', file_id: 'file_frame_1' }],
        duration: 5,
        resolution: '480p',
      },
    });
    assert.equal(res.isError, false);
    assert.equal(submittedBody.model, 'bytedance/seedance-2.5');
    assert.equal(submittedBody.input.type, 'image');
    const sc = res.structuredContent as Record<string, any>;
    assert.equal(sc.routing.watchlist_alias, 'seedance-3');
    assert.equal(sc.routing.requested_model, 'seedance-3');
    assert.equal(sc.routing.live_model, 'bytedance/seedance-2.5');
    assert.equal(sc.routing.status, 'routed_to_live_model');
  } finally {
    await pair.close();
  }
});

test('missing USEFLOWAPI_API_KEY returns actionable 401 FLOW_UNAUTHORIZED without hitting network', async () => {
  let called = false;
  const mockFetch: typeof globalThis.fetch = async () => {
    called = true;
    return jsonResponse({});
  };

  const prev1 = process.env.USEFLOWAPI_API_KEY;
  const prev2 = process.env.FLOWAPI_API_KEY;
  const prev3 = process.env.FLOWAPI_KEY;
  delete process.env.USEFLOWAPI_API_KEY;
  delete process.env.FLOWAPI_API_KEY;
  delete process.env.FLOWAPI_KEY;

  try {
    const pair = await connectPair({ fetch: mockFetch });
    try {
      const res = await pair.client.callTool({
        name: 'generate_image',
        arguments: {
          model: 'flux-4',
          prompt: 'Lighthouse at dawn',
        },
      });
      assert.equal(
        called,
        false,
        'network must not be called when key missing'
      );
      assert.equal(res.isError, true);
      const sc = res.structuredContent as Record<string, any>;
      assert.equal(sc.error.code, 'FLOW_UNAUTHORIZED');
      assert.ok(sc.error.message.includes('USEFLOWAPI_API_KEY'));
      assert.equal(sc.routing.watchlist_alias, 'flux-4');
      assert.equal(sc.routing.live_model, 'black-forest-labs/flux-3.1-image');
    } finally {
      await pair.close();
    }
  } finally {
    if (prev1 !== undefined) process.env.USEFLOWAPI_API_KEY = prev1;
    if (prev2 !== undefined) process.env.FLOWAPI_API_KEY = prev2;
    if (prev3 !== undefined) process.env.FLOWAPI_KEY = prev3;
  }
});

test('get_job_status supports immediate read and server long-poll; list_models exposes watchlist_aliases', async () => {
  const urls: string[] = [];
  const mockFetch: typeof globalThis.fetch = async (input) => {
    const url = String(input);
    urls.push(url);
    if (url.endsWith('/v1/models')) {
      return jsonResponse({
        object: 'list',
        data: [
          { id: 'alibaba/happywan', type: 'video' },
          { id: 'google/nano-banana-3', type: 'image' },
        ],
      });
    }
    if (url.endsWith('/v1/jobs/job_123')) {
      return jsonResponse({ id: 'job_123', status: 'running' });
    }
    if (url.endsWith('/v1/jobs/job_123/status?wait=15')) {
      return jsonResponse({ id: 'job_123', status: 'succeeded' });
    }
    throw new Error(`Unexpected url: ${url}`);
  };

  const pair = await connectPair({
    apiKey: 'flow_sk_test_example',
    fetch: mockFetch,
  });
  try {
    const modelsRes = await pair.client.callTool({
      name: 'list_models',
      arguments: { type: 'video' },
    });
    assert.equal(modelsRes.isError, false);
    const modelsData = modelsRes.structuredContent as Record<string, any>;
    assert.equal(modelsData.data.length, 1);
    assert.equal(modelsData.data[0].id, 'alibaba/happywan');
    assert.ok(
      modelsData.watchlist_aliases.some((a: any) => a.alias === 'seedance-3')
    );

    const immediate = await pair.client.callTool({
      name: 'get_job_status',
      arguments: { job_id: 'job_123' },
    });
    assert.equal((immediate.structuredContent as any).status, 'running');

    const polled = await pair.client.callTool({
      name: 'get_job_status',
      arguments: { job_id: 'job_123', wait_seconds: 15 },
    });
    assert.equal((polled.structuredContent as any).status, 'succeeded');
    assert.ok(urls.some((u) => u.endsWith('/v1/jobs/job_123/status?wait=15')));
  } finally {
    await pair.close();
  }
});

test('generate_video resolves Veo 3.1 default duration to 8s and applies model defaults', async () => {
  const bodies: any[] = [];
  const mockFetch: typeof globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url.endsWith('/v1/generations')) {
      const parsed = JSON.parse(String(init?.body));
      bodies.push(parsed);
      return jsonResponse({ id: 'job_veo_1', status: 'succeeded' }, 202);
    }
    throw new Error(`Unexpected fetch: ${url}`);
  };

  const pair = await connectPair({
    apiKey: 'flow_sk_test_example',
    fetch: mockFetch,
  });
  try {
    await pair.client.callTool({
      name: 'generate_video',
      arguments: { model: 'google/veo-3.1-lite', prompt: 'Ocean waves' },
    });
    await pair.client.callTool({
      name: 'generate_video',
      arguments: { model: 'google/veo-3.1-fast', prompt: 'Mountain sunrise' },
    });
    assert.deepEqual(bodies[0].parameters, {
      resolution: '720p',
      generate_audio: true,
      duration: 8,
    });
    assert.deepEqual(bodies[1].parameters, {
      resolution: '1080p',
      generate_audio: true,
      duration: 8,
    });
  } finally {
    await pair.close();
  }
});

#!/usr/bin/env node
import { serveStdio } from '@modelcontextprotocol/server/stdio';

import { DEFAULT_BASE_URL, GET_API_KEY_URL } from './client.js';
import {
  createUseFlowApiMcpServer,
  MCP_SERVER_NAME,
  MCP_SERVER_VERSION,
} from './server.js';

const args = process.argv.slice(2);

if (args.includes('--version') || args.includes('-v')) {
  process.stdout.write(`${MCP_SERVER_NAME} ${MCP_SERVER_VERSION}\n`);
  process.exit(0);
}

if (args.includes('--help') || args.includes('-h')) {
  process.stdout.write(
    [
      'Usage: npx -y @useflowapi/mcp',
      '',
      'Stdio MCP server for UseFlowAPI (useflowapi.com) AI image & video generation.',
      '',
      'Environment variables:',
      '  USEFLOWAPI_API_KEY   Required for generate_image/generate_video/get_job_status/quote_generation',
      '                       (flow_sk_live_... or $0 flow_sk_test_...)',
      `  USEFLOWAPI_BASE_URL  Optional API base URL (default: ${DEFAULT_BASE_URL})`,
      '',
      `Get an API key: ${GET_API_KEY_URL}`,
      '',
    ].join('\n')
  );
  process.exit(0);
}

serveStdio(() => createUseFlowApiMcpServer(), {
  onerror: (err) => {
    const msg = err instanceof Error ? err.message : String(err);
    process.stderr.write(`[@useflowapi/mcp] ${msg}\n`);
  },
});

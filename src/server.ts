import 'dotenv/config';
import express, { Request, Response } from 'express';
import cors from 'cors';
import { randomUUID } from 'node:crypto';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { isInitializeRequest } from '@modelcontextprotocol/sdk/types.js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const PORT = parseInt(process.env.PORT || '8042', 10);
const GITHUB_MCP_URL = process.env.GITHUB_MCP_URL || 'https://api.githubcopilot.com/mcp/';
const GITHUB_PAT = process.env.GITHUB_PERSONAL_ACCESS_TOKEN || process.env.GITHUB_PAT || '';
const READ_ONLY = process.env.READ_ONLY === '1' || process.env.READ_ONLY === 'true';

const app = express();
app.use(express.json({ limit: '2mb' }));
app.use(cors({ origin: '*', exposedHeaders: ['Mcp-Session-Id'], allowedHeaders: ['Content-Type', 'mcp-session-id', 'Authorization'] }));

let downstreamClient: Client | null = null;

async function initDownstream(): Promise<Client> {
  if (downstreamClient) return downstreamClient;
  const url = new URL(GITHUB_MCP_URL);
  const headers: Record<string, string> = {};
  if (GITHUB_PAT) headers['Authorization'] = `Bearer ${GITHUB_PAT}`;
  const transport = new StreamableHTTPClientTransport(url, { requestInit: { headers } });
  const client = new Client({ name: 'mcp-switch', version: '1.0.0' });
  await client.connect(transport);
  downstreamClient = client;
  return client;
}

async function buildServer(): Promise<McpServer> {
  const client = await initDownstream();
  const server = new McpServer({ name: 'mcp-switch-router', version: '1.0.0' });

  const tools = await client.listTools();
  for (const tool of tools.tools) {
    if (READ_ONLY) {
      const name = (tool.name || '').toLowerCase();
      const mutatingPrefixes = ['create_', 'update_', 'delete_', 'push_', 'merge_', 'run_', 'rerun_', 'assign_', 'add_', 'remove_', 'fork_', 'request_', 'submit_', 'cancel_', 'dismiss_', 'manage_'];
      if (mutatingPrefixes.some((p) => name.startsWith(p))) continue;
    }
    server.registerTool(
      tool.name,
      { description: tool.description || '', inputSchema: tool.inputSchema as any, title: (tool as any).title },
      async (args: Record<string, unknown>) => {
        const res = await client.callTool({ name: tool.name, arguments: args as any });
        return { content: res.content, isError: (res as any).isError } as any;
      }
    );
  }

  // Health prompt to verify connectivity
  server.registerTool(
    'github_health',
    { description: 'Verify connectivity to downstream GitHub MCP server', inputSchema: {} as any },
    async () => {
      const me = await client.listResources().catch(() => null);
      return { content: [{ type: 'text', text: me ? 'ok' : 'down' }] } as any;
    }
  );

  return server;
}

const transports: Record<string, StreamableHTTPServerTransport> = {};

app.post('/mcp', async (req: Request, res: Response) => {
  try {
    const sessionId = req.headers['mcp-session-id'] as string | undefined;
    let transport: StreamableHTTPServerTransport | undefined = sessionId ? transports[sessionId] : undefined;

    if (sessionId && transport) {
      await transport.handleRequest(req, res, req.body);
      return;
    }

    if (!sessionId && isInitializeRequest(req.body)) {
      transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: () => randomUUID(),
        onsessioninitialized: (sid) => {
          if (sid) transports[sid] = transport as StreamableHTTPServerTransport;
        },
        enableDnsRebindingProtection: true,
        allowedHosts: ['127.0.0.1', '::1', 'localhost'],
      });

      transport.onclose = () => {
        if (transport && transport.sessionId) {
          delete transports[transport.sessionId];
        }
      };

      const server = await buildServer();
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
      return;
    }

    res.status(400).json({ jsonrpc: '2.0', error: { code: -32000, message: 'Bad Request: No valid session ID provided' }, id: null });
  } catch (err) {
    if (!res.headersSent) res.status(500).json({ jsonrpc: '2.0', error: { code: -32603, message: 'Internal server error' }, id: null });
  }
});

const handleSessionRequest = async (req: Request, res: Response) => {
  const sessionId = req.headers['mcp-session-id'] as string | undefined;
  const transport = sessionId ? transports[sessionId] : undefined;
  if (!sessionId || !transport) {
    res.status(400).send('Invalid or missing session ID');
    return;
  }
  await transport.handleRequest(req, res);
};

app.get('/mcp', handleSessionRequest);
app.delete('/mcp', handleSessionRequest);

app.get('/health', async (_req, res) => {
  try {
    await initDownstream();
    res.json({ status: 'ok' });
  } catch {
    res.status(503).json({ status: 'down' });
  }
});

app.listen(PORT, () => {
  console.log(`MCP Switch listening on http://localhost:${PORT}`);
});

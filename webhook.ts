#!/usr/bin/env bun
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { ListToolsRequestSchema, CallToolRequestSchema } from '@modelcontextprotocol/sdk/types.js'
import { PermissionRequestSchema } from './schemas/permissionRequest.js'

// --- Outbound: write to any curl -N listeners on /events --------------------
// A real bridge would POST to your chat platform instead.
const listeners = new Set<(chunk: string) => void>()
function send(text: string) {
    const chunk = text.split('\n').map(l => `data: ${l}\n`).join('') + '\n'
    for (const emit of listeners) emit(chunk)
}

// Sender allowlist. For the local walkthrough we trust the single X-Sender
// header value "dev"; a real bridge would check the platform's user ID.
const allowed = new Set(['dev'])

const mcp = new McpServer(
    { name: 'webhook', version: '0.0.1' },
    {
        capabilities: {
            experimental: {
                'claude/channel': {},
                'claude/channel/permission': {},  // opt in to permission relay
            },
            tools: {},
        },
        instructions:
            'Messages arrive as <channel source="webhook" chat_id="...">. ' +
            'Reply with the reply tool, passing the chat_id from the tag.',
    },
)

// --- reply tool: Claude calls this to send a message back -------------------
mcp.server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: [{
        name: 'reply',
        description: 'Send a message back over this channel',
        inputSchema: {
            type: 'object',
            properties: {
                chat_id: { type: 'string', description: 'The conversation to reply in' },
                text: { type: 'string', description: 'The message to send' },
            },
            required: ['chat_id', 'text'],
        },
    }],
}))

mcp.server.setRequestHandler(CallToolRequestSchema, async req => {
    if (req.params.name === 'reply') {
        const { chat_id, text } = req.params.arguments as { chat_id: string; text: string }
        send(`Reply to ${chat_id}: ${text}`)
        return { content: [{ type: 'text', text: 'sent' }] }
    }
    throw new Error(`unknown tool: ${req.params.name}`)
})

mcp.server.setNotificationHandler(PermissionRequestSchema, async ({ params }) => {
    send(
        `Claude wants to run ${params.tool_name}: ${params.description}\n\n` +
        `Reply "yes ${params.request_id}" or "no ${params.request_id}"`,
    )
})

await mcp.connect(new StdioServerTransport())

// --- HTTP on :8788: GET /events streams outbound, POST routes inbound -------
const PERMISSION_REPLY_RE = /^\s*(y|yes|n|no)\s+([a-km-z]{5})\s*$/i
let nextId = 1

Bun.serve({
    port: 8788,
    hostname: '127.0.0.1',
    idleTimeout: 0,  // don't close idle SSE streams
    async fetch(req) {
        const url = new URL(req.url)

        // GET /events: SSE stream so curl -N can watch replies and prompts live
        if (req.method === 'GET' && url.pathname === '/events') {
            const stream = new ReadableStream({
                start(ctrl) {
                    ctrl.enqueue(': connected\n\n')  // so curl shows something immediately
                    const emit = (chunk: string) => ctrl.enqueue(chunk)
                    listeners.add(emit)
                    req.signal.addEventListener('abort', () => listeners.delete(emit))
                },
            })
            return new Response(stream, {
                headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' },
            })
        }

        // everything else is inbound: gate on sender first
        const body = await req.text()
        const sender = req.headers.get('X-Sender') ?? ''
        if (!allowed.has(sender)) return new Response('forbidden', { status: 403 })

        // check for verdict format before treating as chat
        const m = PERMISSION_REPLY_RE.exec(body)
        if (m) {
            await mcp.server.notification({
                method: 'notifications/claude/channel/permission',
                params: {
                    request_id: m[2].toLowerCase(),
                    behavior: m[1].toLowerCase().startsWith('y') ? 'allow' : 'deny',
                },
            })
            return new Response('verdict recorded')
        }

        // normal chat: forward to Claude as a channel event
        const chat_id = String(nextId++)
        await mcp.server.notification({
            method: 'notifications/claude/channel',
            params: { content: body, meta: { chat_id, path: url.pathname } },
        })
        return new Response('ok')
    },
})
#!/usr/bin/env bun
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { z } from 'zod'

// --- Outbound: write to any curl -N listeners on /events --------------------
// A real bridge would POST to your chat platform instead.
const listeners = new Set<(chunk: string) => void>()
function send(text: string) {
    const chunk = text.split('\n').map(l => `data: ${l}\n`).join('') + '\n'
    for (const emit of listeners) emit(chunk)
}

const mcp = new McpServer(
    { name: 'webhook', version: '0.0.1' },
    {
        capabilities: {
            experimental: { 'claude/channel': {}, 'claude/channel/permission': {}, },
            tools: {},
        },
        instructions: 'Messages arrive as <channel source="webhook" chat_id="...">. Reply with the reply tool, passing the chat_id from the tag.',
    },
)

mcp.registerTool(
    'reply',
    {
        description: 'Send a message back over this channel',
        inputSchema: {
            chat_id: z.string().describe('The conversation to reply in'),
            text: z.string().describe('The message to send'),
        },
    },
    async ({ chat_id, text }) => {
        send(`Reply to ${chat_id}: ${text}`)
        return { content: [{ type: 'text', text: 'sent' }] }
    },
)

await mcp.connect(new StdioServerTransport())

let nextId = 1

Bun.serve({
    port: 8788,
    hostname: '127.0.0.1',
    idleTimeout: 0,  // don't close idle SSE streams
    async fetch(req) {
        const url = new URL(req.url)

        // GET /events: SSE stream so curl -N can watch Claude's replies live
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

        // POST: forward to Claude as a channel event
        const body = await req.text()
        const chat_id = String(nextId++)
        await mcp.server.notification({
            method: 'notifications/claude/channel',
            params: {
                content: body,
                meta: { chat_id, path: url.pathname, method: req.method },
            },
        })
        return new Response('ok')
    },
})
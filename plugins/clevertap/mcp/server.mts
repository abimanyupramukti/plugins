#!/usr/bin/env node
// CleverTap TEST-project push MCP server over stdio (newline-delimited JSON-RPC 2.0).
// stdout carries protocol messages only; diagnostics go to stderr.
// Requires Node 22.18+ (runs TypeScript directly, no install step).

import { createInterface } from 'node:readline'
import { CleverTapClient, DASHBOARD_ID } from './clevertap.mts'
import { tools } from './tools.mts'

const SERVER_INFO = { name: 'clevertap', version: '0.1.0' }
const SUPPORTED_PROTOCOLS = ['2025-06-18', '2025-03-26', '2024-11-05']

type Id = string | number | null
interface Message {
  jsonrpc?: string
  id?: Id
  method?: string
  params?: Record<string, unknown>
}

const send = (message: Record<string, unknown>) => process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`)
const reply = (id: Id, result: unknown) => send({ id, result })
const fail = (id: Id, code: number, message: string) => send({ id, error: { code, message } })

// The passcode is read from the Keychain per request, so the server always starts
// and a missing setup shows up as a readable tool error.
const client = new CleverTapClient()

async function callTool(id: Id, params: Record<string, unknown>) {
  const tool = tools.find((entry) => entry.name === params.name)
  if (!tool) return fail(id, -32602, `Unknown tool: ${String(params.name)}`)
  const args = (params.arguments ?? {}) as Record<string, unknown>
  try {
    const result = await tool.run(client, args)
    reply(id, { content: [{ type: 'text', text: JSON.stringify(result) }] })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    reply(id, { content: [{ type: 'text', text: message }], isError: true })
  }
}

async function handle(message: Message) {
  const { id, method, params = {} } = message
  const isRequest = id !== undefined && id !== null
  switch (method) {
    case 'initialize': {
      const requested = String(params.protocolVersion ?? '')
      const protocolVersion = SUPPORTED_PROTOCOLS.includes(requested) ? requested : SUPPORTED_PROTOCOLS[0]
      return reply(id ?? null, {
        protocolVersion,
        capabilities: { tools: {} },
        serverInfo: SERVER_INFO,
        instructions: `Test pushes to the CleverTap TEST project (${DASHBOARD_ID}) only. Load the clevertap:test-push skill first. find_devices → preview_push → show the preview to the user and get their OK → send_push → check_delivery. Never send without the user's OK on the preview.`,
      })
    }
    case 'ping':
      return reply(id ?? null, {})
    case 'tools/list':
      return reply(id ?? null, {
        tools: tools.map(({ name, description, inputSchema, readOnly }) => ({
          name,
          description,
          inputSchema,
          annotations: { readOnlyHint: readOnly, destructiveHint: false, openWorldHint: true },
        })),
      })
    case 'tools/call':
      return callTool(id ?? null, params)
    default:
      if (method?.startsWith('notifications/') || !isRequest) return
      return fail(id, -32601, `Method not found: ${method}`)
  }
}

const lines = createInterface({ input: process.stdin })
lines.on('line', (line) => {
  if (line.trim() === '') return
  let message: Message
  try {
    message = JSON.parse(line) as Message
  } catch {
    return fail(null, -32700, 'Parse error')
  }
  handle(message).catch((error: unknown) => {
    process.stderr.write(`clevertap: ${error instanceof Error ? error.stack : String(error)}\n`)
    if (message.id !== undefined && message.id !== null) fail(message.id, -32603, 'Internal error')
  })
})

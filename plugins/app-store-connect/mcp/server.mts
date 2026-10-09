#!/usr/bin/env node
// Read-only App Store Connect MCP server over stdio (newline-delimited JSON-RPC 2.0).
// stdout carries protocol messages only; diagnostics go to stderr.
// Requires Node 22.18+ (runs TypeScript directly, no install step).

import { createInterface } from 'node:readline'
import { AscClient, SetupRequiredError, loadCredentials } from './asc.mts'
import { compact, tools } from './tools.mts'

const SERVER_INFO = { name: 'app-store-connect', version: '0.1.0' }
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

// Credentials are read on first tool call, not at startup, so the server always
// starts and a missing setup shows up as a readable tool error.
let client: AscClient | undefined
function getClient(): AscClient {
  client ??= new AscClient(loadCredentials())
  return client
}

async function callTool(id: Id, params: Record<string, unknown>) {
  const tool = tools.find((entry) => entry.name === params.name)
  if (!tool) return fail(id, -32602, `Unknown tool: ${String(params.name)}`)
  const args = (params.arguments ?? {}) as Record<string, unknown>
  try {
    const result = compact(await tool.run(getClient(), args))
    reply(id, { content: [{ type: 'text', text: JSON.stringify(result) }] })
  } catch (error) {
    if (error instanceof SetupRequiredError) client = undefined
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
        instructions:
          'Read-only App Store Connect / Xcode Cloud data. Start from list_ci_products or list_workflows (bundle_id works). Workflow environment variables and post-actions are not exposed by the API.',
      })
    }
    case 'ping':
      return reply(id ?? null, {})
    case 'tools/list':
      return reply(id ?? null, {
        tools: tools.map(({ name, description, inputSchema }) => ({
          name,
          description,
          inputSchema,
          annotations: { readOnlyHint: true, openWorldHint: true },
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
    process.stderr.write(`app-store-connect: ${error instanceof Error ? error.stack : String(error)}\n`)
    if (message.id !== undefined && message.id !== null) fail(message.id, -32603, 'Internal error')
  })
})

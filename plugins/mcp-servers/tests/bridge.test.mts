import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { Bridge, type Message } from '../mcp/bridge.mts'
import { keyPath, readKey, remoteServices } from '../mcp/services.mts'

const initialize: Message = { jsonrpc: '2.0', id: 0, method: 'initialize', params: {} }
const listTools: Message = { jsonrpc: '2.0', id: 1, method: 'tools/list' }
const initialized: Message = { jsonrpc: '2.0', method: 'notifications/initialized' }

interface Call {
  headers: Headers
  message: Message
}

function connect(answer: (call: Call) => Response) {
  const calls: Call[] = []
  const sent: Message[] = []
  const fetchImpl = (async (_url, init) => {
    const call = { headers: new Headers(init?.headers), message: JSON.parse(String(init?.body)) as Message }
    calls.push(call)
    return answer(call)
  }) as typeof fetch
  return { bridge: new Bridge(remoteServices.linear, 'fake-key', (message) => sent.push(message), fetchImpl), calls, sent }
}

const json = (body: unknown, headers = {}) =>
  new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json', ...headers } })
const accepted = () => new Response(null, { status: 202 })
const openSession = (session: string) =>
  json({ jsonrpc: '2.0', id: 0, result: { protocolVersion: '2025-06-18' } }, { 'mcp-session-id': session })

test('sends the key and carries the session into later requests', async () => {
  const { bridge, calls, sent } = connect(({ message }) =>
    message.method === 'initialize' ? openSession('s1') : json({ jsonrpc: '2.0', id: 1, result: {} }),
  )
  await bridge.forward(initialize)
  await bridge.forward(listTools)
  assert.equal(calls[0].headers.get('authorization'), 'Bearer fake-key')
  assert.equal(calls[1].headers.get('mcp-session-id'), 's1')
  assert.equal(calls[1].headers.get('mcp-protocol-version'), '2025-06-18')
  assert.deepEqual(sent.map(({ id }) => id), [0, 1])
})

test('passes on every event of a stream split in the middle of a character', async () => {
  const progress = { jsonrpc: '2.0', method: 'notifications/progress', params: { message: 'é' } }
  const result = { jsonrpc: '2.0', id: 1, result: {} }
  const bytes = new TextEncoder().encode(`event: message\r\ndata: ${JSON.stringify(progress)}\r\n\r\ndata: ${JSON.stringify(result)}\n\n`)
  const splitAt = bytes.indexOf(0xc3) + 1
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(bytes.slice(0, splitAt))
      controller.enqueue(bytes.slice(splitAt))
      controller.close()
    },
  })
  const { bridge, sent } = connect(() => new Response(body, { headers: { 'content-type': 'text/event-stream' } }))
  await bridge.forward(listTools)
  assert.deepEqual(sent, [progress, result])
})

test('opens one new session when requests sent together find it expired', async () => {
  let current = 's1'
  const { bridge, calls, sent } = connect(({ headers, message }) => {
    if (message.method === 'initialize') return openSession(current)
    if (headers.get('mcp-session-id') !== current) return new Response('expired', { status: 404 })
    return message.id === undefined ? accepted() : json({ jsonrpc: '2.0', id: message.id, result: {} })
  })
  await bridge.forward(initialize)
  current = 's2'
  await Promise.all([bridge.forward(listTools), bridge.forward({ ...listTools, id: 2 })])
  assert.equal(calls.filter(({ message }) => message.method === 'initialize').length, 2)
  assert.deepEqual(sent.map(({ id, error }) => [id, error]), [[0, undefined], [1, undefined], [2, undefined]])
})

test('answers a rejected request with the reason and without the key', async () => {
  const { bridge, sent } = connect(() => new Response('bad key', { status: 401 }))
  await bridge.forward(listTools)
  assert.equal(sent[0].id, 1)
  assert.equal(sent[0].error?.message, 'https://mcp.linear.app/mcp answered 401: bad key')
})

test('answers a request whose stream ends early', async () => {
  const { bridge, sent } = connect(() => new Response('', { headers: { 'content-type': 'text/event-stream' } }))
  await bridge.forward(listTools)
  assert.match(sent[0].error?.message ?? '', /before answering/)
})

test('reads a key file and names its path when it is missing or empty', () => {
  const home = mkdtempSync(join(tmpdir(), 'mcp-keys-'))
  assert.throws(() => readKey(remoteServices.linear, home), new RegExp(keyPath(remoteServices.linear, home)))
  mkdirSync(dirname(keyPath(remoteServices.linear, home)), { recursive: true })
  writeFileSync(keyPath(remoteServices.linear, home), '\n')
  assert.throws(() => readKey(remoteServices.linear, home), /No key found/)
  writeFileSync(keyPath(remoteServices.linear, home), 'abc\n')
  assert.equal(readKey(remoteServices.linear, home), 'abc')
})

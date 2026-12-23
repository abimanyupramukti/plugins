#!/usr/bin/env node

import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { API_ORIGIN, loadCredentials, readPrivateKey, signToken } from '../mcp/asc.mts'

const USAGE = `usage: node asc.mts <METHOD> <path> [--body <file.json> | --body-json '<json>'] [--summary '<text>'] [--step <n>/<total>] [--content-file <new file>] [--apply]

GET sends immediately. Any other method prints a dry run unless --apply is given.
--summary and --step describe the write for the dry run and the confirmation prompt.
Certificate and profile content is never printed; --content-file saves it, decoded, to a new file.
<path> is /v1/... or a full ${API_ORIGIN}/... URL (for links.next).`

const METHODS = ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'] as const
const REQUEST_TIMEOUT_MS = 30_000
const HIDDEN_FIELDS: readonly string[] = ['certificateContent', 'profileContent']
const STEP_FORMAT = /^[1-9]\d*\/[1-9]\d*$/

type Method = (typeof METHODS)[number]

export interface ParsedArguments {
  method: Method
  path: string
  body?: unknown
  summary?: string
  step?: string
  contentFile?: string
  apply: boolean
}

export class UsageError extends Error {}

export interface Io {
  fetchImpl: typeof fetch
  authorization: () => string
  print: (line: string) => void
  readFile: (path: string) => string
  fileExists: (path: string) => boolean
  writeNewFile: (path: string, content: Buffer) => void
}

export function parseArguments(argv: string[], readFile: (path: string) => string = (path) => readFileSync(path, 'utf8')): ParsedArguments {
  const positional: string[] = []
  let bodyFile: string | undefined
  let bodyJson: string | undefined
  let summary: string | undefined
  let step: string | undefined
  let contentFile: string | undefined
  let apply = false

  for (let index = 0; index < argv.length; index++) {
    const argument = argv[index]
    if (argument === '--apply') apply = true
    else if (['--body', '--body-json', '--summary', '--step', '--content-file'].includes(argument)) {
      const value = argv[++index]
      if (value === undefined) throw new UsageError(`${argument} needs a value`)
      if (argument === '--body') bodyFile = value
      else if (argument === '--body-json') bodyJson = value
      else if (argument === '--summary') summary = value
      else if (argument === '--content-file') contentFile = value
      else step = value
    } else if (argument.startsWith('--')) throw new UsageError(`unknown option ${argument}`)
    else positional.push(argument)
  }

  if (positional.length !== 2) throw new UsageError('expected <METHOD> <path>')
  const method = positional[0].toUpperCase() as Method
  if (!METHODS.includes(method)) throw new UsageError(`unsupported method ${positional[0]}; use ${METHODS.join(', ')}`)
  if (bodyFile !== undefined && bodyJson !== undefined) throw new UsageError('use --body or --body-json, not both')
  if (method === 'GET' && (bodyFile !== undefined || bodyJson !== undefined)) throw new UsageError('GET takes no body')
  if (step !== undefined && !STEP_FORMAT.test(step)) throw new UsageError('--step takes <n>/<total>, such as 2/3')

  const rawBody = bodyFile !== undefined ? readBodyFile(bodyFile, readFile) : bodyJson
  return { method, path: positional[1], body: rawBody === undefined ? undefined : parseJson(rawBody), summary, step, contentFile, apply }
}

function readBodyFile(path: string, readFile: (path: string) => string): string {
  try {
    return readFile(path)
  } catch {
    throw new UsageError(`cannot read body file ${path}`)
  }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    throw new UsageError('the body is not valid JSON')
  }
}

export function requestUrl(path: string, base: string = process.env.ASC_API_BASE_URL || API_ORIGIN): string {
  const root = base.replace(/\/+$/, '')
  if (/^https?:\/\//.test(path)) {
    const link = new URL(path)
    if (link.origin !== API_ORIGIN) throw new UsageError(`refusing to send the token to ${link.origin}`)
    return `${root}${link.pathname}${link.search}`
  }
  if (!/^\/v\d+\//.test(path)) throw new UsageError('the path must start with /v1/ (or /v2/, /v3/) or be a full URL')
  return `${root}${path}`
}

export function describeDryRun(request: ParsedArguments, url: string): string[] {
  const lines = [`dry run: ${request.method} ${url}`]
  if (request.step !== undefined) lines.push(`step: ${request.step}`)
  if (request.summary !== undefined) lines.push(`summary: ${request.summary}`)
  if (request.contentFile !== undefined) lines.push(`content file: ${request.contentFile}`)
  if (request.body !== undefined) lines.push(JSON.stringify(request.body, null, 2))
  lines.push('dry run: add --apply to send')
  return lines
}

export function withoutContent(payload: unknown): { shown: unknown; contents: string[] } {
  const contents: string[] = []
  const shown: unknown = JSON.parse(JSON.stringify(payload), (key, value: unknown) => {
    if (!HIDDEN_FIELDS.includes(key) || typeof value !== 'string') return value
    contents.push(value)
    return '(hidden; save it with --content-file)'
  })
  return { shown, contents }
}

interface AppleError {
  status?: string
  code?: string
  title?: string
  detail?: string
}

export function describeErrors(payload: unknown): string[] {
  const errors = (payload as { errors?: AppleError[] } | undefined)?.errors ?? []
  return errors.map((error) => [error.code, error.detail ?? error.title].filter(Boolean).join(': '))
}

async function send(request: ParsedArguments, url: string, io: Io): Promise<number> {
  const headers: Record<string, string> = { Authorization: io.authorization(), Accept: 'application/json' }
  if (request.body !== undefined) headers['Content-Type'] = 'application/json'
  const response = await io.fetchImpl(url, {
    method: request.method,
    headers,
    body: request.body === undefined ? undefined : JSON.stringify(request.body),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
  const text = await response.text()
  const payload = text === '' ? undefined : safeJson(text)

  if (!response.ok) {
    io.print(`HTTP ${response.status}`)
    const details = describeErrors(payload)
    for (const detail of details.length > 0 ? details : [response.statusText]) io.print(detail)
    return 1
  }
  if (request.method !== 'GET') io.print(`HTTP ${response.status}`)
  const { shown, contents } = payload === undefined ? { shown: undefined, contents: [] } : withoutContent(payload)
  if (shown !== undefined) io.print(JSON.stringify(shown, null, 2))
  return request.contentFile === undefined ? 0 : saveContent(request.contentFile, contents, io)
}

function saveContent(path: string, contents: string[], io: Io): number {
  if (contents.length !== 1) {
    io.print(`nothing saved: the response holds ${contents.length} contents, and --content-file needs exactly one`)
    return 1
  }
  io.writeNewFile(path, Buffer.from(contents[0], 'base64'))
  io.print(`saved the content to ${path}`)
  return 0
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

export async function run(argv: string[], io: Io): Promise<number> {
  if (argv.includes('-h') || argv.includes('--help')) {
    io.print(USAGE)
    return 0
  }
  let request: ParsedArguments
  let url: string
  try {
    request = parseArguments(argv, io.readFile)
    url = requestUrl(request.path)
    if (request.contentFile !== undefined && io.fileExists(request.contentFile)) {
      throw new UsageError(`${request.contentFile} already exists; choose a new file`)
    }
  } catch (error) {
    if (!(error instanceof UsageError)) throw error
    io.print(`${error.message}\n${USAGE}`)
    return 2
  }

  if (request.method !== 'GET' && !request.apply) {
    for (const line of describeDryRun(request, url)) io.print(line)
    return 0
  }
  return send(request, url, io)
}

function realAuthorization(): string {
  const credentials = loadCredentials()
  const token = signToken(credentials, readPrivateKey(credentials.privateKeyPath), Math.floor(Date.now() / 1000))
  return `Bearer ${token}`
}

const invokedDirectly = process.argv[1] !== undefined && resolve(process.argv[1]) === import.meta.filename

if (invokedDirectly) {
  run(process.argv.slice(2), {
    fetchImpl: fetch,
    authorization: realAuthorization,
    print: (line) => console.log(line),
    readFile: (path) => readFileSync(path, 'utf8'),
    fileExists: existsSync,
    writeNewFile: (path, content) => writeFileSync(path, content, { flag: 'wx' }),
  })
    .then((code) => process.exit(code))
    .catch((error: unknown) => {
      console.error(error instanceof Error ? error.message : String(error))
      process.exit(1)
    })
}

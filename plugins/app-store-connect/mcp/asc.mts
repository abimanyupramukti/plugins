// App Store Connect API client: credentials, ES256 token, requests, paging.
// Node built-ins only, so the plugin runs without an install step.

import { createPrivateKey, sign, type KeyObject } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const SETUP_COMMAND = `node ${join(import.meta.dirname, 'setup.mts')}`

export const API_ORIGIN = 'https://api.appstoreconnect.apple.com'
export const CONFIG_DIR = join(homedir(), '.appstoreconnect')
export const CONFIG_PATH = join(CONFIG_DIR, 'config.json')
export const KEYS_DIR = join(CONFIG_DIR, 'private_keys')

const TOKEN_LIFETIME_SECONDS = 1200
const REFRESH_MARGIN_SECONDS = 60
const REQUEST_TIMEOUT_MS = 30_000
export const MAX_PAGES = 50

export interface Credentials {
  issuerId?: string
  keyId: string
  privateKeyPath: string
}

export class SetupRequiredError extends Error {}

export class AscError extends Error {
  readonly status: number
  readonly code?: string

  constructor(status: number, message: string, code?: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

export interface Resource {
  id: string
  type: string
  attributes?: Record<string, unknown>
  relationships?: Record<string, { data?: Ref | Ref[] | null }>
}

export interface Ref {
  id: string
  type: string
}

export interface Document {
  data: Resource[]
  included: Resource[]
  truncated?: boolean
}

// Where Apple's altool looks for AuthKey_<KEY_ID>.p8, in its order.
export function keySearchDirs(): string[] {
  const dirs = [join(homedir(), 'private_keys'), join(homedir(), '.private_keys'), KEYS_DIR]
  if (process.env.API_PRIVATE_KEYS_DIR) dirs.push(process.env.API_PRIVATE_KEYS_DIR)
  return dirs
}

function readConfigFile(): Partial<Credentials> {
  if (!existsSync(CONFIG_PATH)) return {}
  try {
    const parsed = JSON.parse(readFileSync(CONFIG_PATH, 'utf8')) as Record<string, unknown>
    const text = (value: unknown) => (typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined)
    return { issuerId: text(parsed.issuerId), keyId: text(parsed.keyId), privateKeyPath: text(parsed.privateKeyPath) }
  } catch {
    throw new SetupRequiredError(`${CONFIG_PATH} is not valid JSON. Run the setup helper again.`)
  }
}

const expandHome = (path: string) => (path.startsWith('~/') ? join(homedir(), path.slice(2)) : path)

// Environment variables override ~/.appstoreconnect/config.json field by field.
export function loadCredentials(): Credentials {
  const file = readConfigFile()
  const issuerId = process.env.ASC_ISSUER_ID?.trim() || file.issuerId
  const keyId = process.env.ASC_KEY_ID?.trim() || file.keyId
  if (!keyId) {
    throw new SetupRequiredError(
      `App Store Connect credentials are not configured. Run the setup helper in a terminal: ${SETUP_COMMAND}`,
    )
  }
  const explicit = process.env.ASC_PRIVATE_KEY_PATH?.trim() || file.privateKeyPath
  const candidates = explicit ? [expandHome(explicit)] : keySearchDirs().map((dir) => join(dir, `AuthKey_${keyId}.p8`))
  const privateKeyPath = candidates.find((path) => existsSync(path))
  if (!privateKeyPath) {
    throw new SetupRequiredError(
      `No private key found for key ID ${keyId} (looked in ${candidates.join(', ')}). Run the setup helper in a terminal: ${SETUP_COMMAND}`,
    )
  }
  return { issuerId, keyId, privateKeyPath }
}

export function readPrivateKey(path: string): KeyObject {
  let key: KeyObject
  try {
    key = createPrivateKey(readFileSync(path, 'utf8'))
  } catch {
    throw new SetupRequiredError(`${path} is not a readable .p8 private key.`)
  }
  if (key.asymmetricKeyType !== 'ec' || key.asymmetricKeyDetails?.namedCurve !== 'prime256v1') {
    throw new SetupRequiredError(`${path} is not a P-256 key; App Store Connect keys are ES256.`)
  }
  return key
}

const base64url = (data: Buffer | string) => Buffer.from(data).toString('base64url')

export function signToken(credentials: Credentials, key: KeyObject, nowSeconds: number): string {
  const header = base64url(JSON.stringify({ alg: 'ES256', kid: credentials.keyId, typ: 'JWT' }))
  // Team keys identify with iss; individual keys use sub: "user" and no iss.
  const subject = credentials.issuerId ? { iss: credentials.issuerId } : { sub: 'user' }
  const payload = base64url(
    JSON.stringify({ ...subject, iat: nowSeconds, exp: nowSeconds + TOKEN_LIFETIME_SECONDS, aud: 'appstoreconnect-v1' }),
  )
  // ieee-p1363 gives the raw r||s signature JWS requires; Node's default is DER.
  const signature = sign('sha256', Buffer.from(`${header}.${payload}`), { key, dsaEncoding: 'ieee-p1363' })
  return `${header}.${payload}.${base64url(signature)}`
}

export const refs = (data: Ref | Ref[] | null | undefined): Ref[] => (Array.isArray(data) ? data : data ? [data] : [])

export class AscClient {
  private readonly base: string
  private readonly credentials: Credentials
  private readonly key: KeyObject
  private cached: { token: string; expiresAt: number } | null = null

  constructor(credentials: Credentials, base = process.env.ASC_API_BASE_URL || API_ORIGIN) {
    this.credentials = credentials
    this.key = readPrivateKey(credentials.privateKeyPath)
    this.base = base.replace(/\/+$/, '')
  }

  private token(): string {
    const now = Math.floor(Date.now() / 1000)
    if (this.cached && now < this.cached.expiresAt - REFRESH_MARGIN_SECONDS) return this.cached.token
    const token = signToken(this.credentials, this.key, now)
    this.cached = { token, expiresAt: now + TOKEN_LIFETIME_SECONDS }
    return token
  }

  // Paths are relative to the API origin. Absolute links from the API (links.next)
  // are re-rooted on the configured base so a proxy stays in the path.
  private url(pathOrLink: string): string {
    if (!/^https?:\/\//.test(pathOrLink)) return `${this.base}${pathOrLink}`
    const link = new URL(pathOrLink)
    return `${this.base}${link.pathname}${link.search}`
  }

  async get(path: string): Promise<Record<string, unknown>> {
    const response = await fetch(this.url(path), {
      headers: { Authorization: `Bearer ${this.token()}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
    if (!response.ok) throw await toError(response)
    return (await response.json()) as Record<string, unknown>
  }

  async getOne(path: string): Promise<{ data: Resource; included: Resource[] }> {
    const body = await this.get(path)
    return { data: body.data as Resource, included: (body.included as Resource[] | undefined) ?? [] }
  }

  // Follows links.next. `stop` ends early once enough data has arrived.
  async getAll(path: string, stop?: (data: Resource[]) => boolean): Promise<Document> {
    const data: Resource[] = []
    const included: Resource[] = []
    const seen = new Set<string>()
    let next: string | undefined = path
    while (next && !seen.has(next)) {
      if (seen.size === MAX_PAGES) return { data, included, truncated: true }
      seen.add(next)
      const body = await this.get(next)
      data.push(...((body.data as Resource[] | undefined) ?? []))
      included.push(...((body.included as Resource[] | undefined) ?? []))
      if (stop?.(data)) break
      next = (body.links as { next?: string } | undefined)?.next
    }
    return { data, included }
  }
}

async function toError(response: Response): Promise<AscError> {
  let detail = response.statusText
  let code: string | undefined
  try {
    const body = (await response.json()) as { errors?: { code?: string; title?: string; detail?: string }[] }
    const first = body.errors?.[0]
    detail = first?.detail ?? first?.title ?? detail
    code = first?.code
  } catch {
    // Not JSON; keep the status text.
  }
  const hints: Record<number, string> = {
    401: 'Check the issuer ID, key ID and .p8 file, and that the key is not revoked.',
    403: "The API key's role does not allow this request.",
    429: 'Rate limit reached for this API key; wait before retrying.',
  }
  const summary = `App Store Connect ${response.status}${code ? ` ${code}` : ''}: ${detail.replace(/\.?$/, '.')}`
  return new AscError(response.status, [summary, hints[response.status]].filter(Boolean).join(' '), code)
}

export const query = (params: Record<string, string | number | undefined>) =>
  Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== '')
    .map(([name, value]) => `${encodeURIComponent(name)}=${encodeURIComponent(String(value))}`)
    .join('&')

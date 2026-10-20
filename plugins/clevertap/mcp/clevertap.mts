// CleverTap server API client for the TEST project only: Keychain passcode,
// requests, retries. Node built-ins only, so the plugin runs without an install step.

import { execFile } from 'node:child_process'
import { join } from 'node:path'
import { promisify } from 'node:util'

const run = promisify(execFile)

export const SETUP_COMMAND = `node ${join(import.meta.dirname, 'setup.mts')}`

// The TEST project is the only one this plugin can reach. Production
// (6Z6-5Z4-R56Z) is deliberately not configurable.
export const ACCOUNT_ID = '7Z6-5Z4-R56Z'
export const DASHBOARD_ID = 'TEST-7Z6-5Z4-R56Z'
export const API_ORIGIN = 'https://sg1.api.clevertap.com'
export const KEYCHAIN_SERVICE = 'clevertap-mcp'

const SECURITY = '/usr/bin/security'
const REQUEST_TIMEOUT_MS = 30_000
const RETRY_DELAYS_MS = [1000, 2000, 4000, 8000, 16000]

export class SetupRequiredError extends Error {}

export class CleverTapError extends Error {
  readonly status: number
  readonly code?: number

  constructor(status: number, message: string, code?: number) {
    super(message)
    this.status = status
    this.code = code
  }
}

// Reads the passcode on every call so a re-run of setup takes effect without a restart.
export async function readPasscode(): Promise<string> {
  try {
    const { stdout } = await run(SECURITY, [
      'find-generic-password',
      '-s',
      KEYCHAIN_SERVICE,
      '-a',
      ACCOUNT_ID,
      '-w',
    ])
    const passcode = stdout.replace(/\n$/, '')
    if (passcode === '') throw new SetupRequiredError(missingMessage())
    return passcode
  } catch (error) {
    if (error instanceof SetupRequiredError) throw error
    const stderr = String((error as { stderr?: string }).stderr ?? '')
    if (/interaction is not allowed/i.test(stderr)) {
      throw new SetupRequiredError(
        'The login keychain is locked or not reachable from this session. Unlock it (log in, or run `security unlock-keychain` in a terminal) and try again.',
      )
    }
    throw new SetupRequiredError(missingMessage())
  }
}

const missingMessage = () =>
  `No CleverTap passcode in the Keychain (service ${KEYCHAIN_SERVICE}, account ${ACCOUNT_ID}). Ask the user to run the setup helper in their own terminal: ${SETUP_COMMAND}`

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export class CleverTapClient {
  private readonly passcode: () => Promise<string>

  constructor(passcode: () => Promise<string> = readPasscode) {
    this.passcode = passcode
  }

  async get(path: string): Promise<Record<string, unknown>> {
    return this.request('GET', path)
  }

  async post(path: string, body: unknown): Promise<Record<string, unknown>> {
    return this.request('POST', path, body)
  }

  private async request(method: string, path: string, body?: unknown): Promise<Record<string, unknown>> {
    const headers: Record<string, string> = {
      'X-CleverTap-Account-Id': ACCOUNT_ID,
      'X-CleverTap-Passcode': await this.passcode(),
      Accept: 'application/json',
    }
    if (body !== undefined) headers['Content-Type'] = 'application/json'

    for (let attempt = 0; ; attempt++) {
      const response = await fetch(`${API_ORIGIN}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      })
      const retryable = response.status === 429 || response.status >= 500
      if (retryable && attempt < RETRY_DELAYS_MS.length) {
        await sleep(RETRY_DELAYS_MS[attempt])
        continue
      }
      return parse(response)
    }
  }
}

const authHint = `Either the passcode is wrong, expired or revoked (ask the user to create a new one and re-run setup: ${SETUP_COMMAND}), or ACCOUNT_ID in clevertap.mts doesn't match the project's API account ID.`

async function parse(response: Response): Promise<Record<string, unknown>> {
  let json: Record<string, unknown> = {}
  try {
    json = (await response.json()) as Record<string, unknown>
  } catch {
    // Not JSON; fall through with the status text.
  }
  if (response.ok && json.status !== 'fail') return json
  // The docs list 404 for "no profile" but also show 200 with record: null; callers
  // treat both as "not found".
  if (response.status === 404) return { status: 'success', record: null }
  const code = typeof json.code === 'number' ? json.code : undefined
  const detail = String(json.error ?? response.statusText ?? 'request failed')
  const hints: Record<number, string> = {
    401: authHint,
    403: authHint,
    429: 'Too many concurrent requests; wait and retry.',
  }
  const summary = `CleverTap ${response.status}${code === undefined ? '' : ` code ${code}`}: ${detail.replace(/\.?$/, '.')}`
  return Promise.reject(new CleverTapError(response.status, [summary, hints[response.status]].filter(Boolean).join(' '), code))
}

export const query = (params: Record<string, string | number | undefined>) =>
  Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== '')
    .map(([name, value]) => `${encodeURIComponent(name)}=${encodeURIComponent(String(value))}`)
    .join('&')

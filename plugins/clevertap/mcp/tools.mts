// TEST-project push tools. Sending is two-step: preview_push resolves the target
// and returns a previewId; send_push only accepts that id, so nothing goes out
// that was not shown first.

import { randomBytes } from 'node:crypto'
import { CleverTapClient, CleverTapError, query } from './clevertap.mts'

type Args = Record<string, unknown>

export interface Tool {
  name: string
  description: string
  inputSchema: Record<string, unknown>
  readOnly: boolean
  run: (client: CleverTapClient, args: Args) => Promise<unknown>
}

const PREVIEW_LIFETIME_MS = 10 * 60 * 1000
const EVENT_LOOKBACK_DAYS = 2
const EVENT_PAGE_LIMIT = 20
const RESERVED_KEYS = new Set(['deep_link', 'wzrk_dl', 'mutable-content'])

const BUILDS = {
  debug: { scheme: 'NinetyNineDev', apns: 'sandbox' },
  dev: { scheme: 'NinetyNineAdhoc (Dev / TestFlight)', apns: 'production' },
} as const
type Build = keyof typeof BUILDS

interface Preview {
  objectId: string
  payload: Record<string, unknown>
  expiresAt: number
}

const previews = new Map<string, Preview>()
const lastSentAt = new Map<string, number>()

const string = (args: Args, name: string): string | undefined => {
  const value = args[name]
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined
}

const requireString = (args: Args, name: string): string => {
  const value = string(args, name)
  if (!value) throw new Error(`${name} is required`)
  return value
}

const tokenTail = (token: unknown) => (typeof token === 'string' && token !== '' ? `…${token.slice(-6)}` : undefined)

const LAST_SEEN_KEYS = ['ls', 'last_seen', 'lastSeen']

interface Device {
  objectId: string
  platform?: string
  hasPushToken: boolean
  pushToken?: string
  appVersion?: string
  osVersion?: string
  model?: string
  lastSeen?: number
  // YYYYMMDDHHMMSS from the Events API, set when profile.json has no last-seen.
  lastAppLaunched?: number
}

function devicesOf(record: Record<string, unknown>): Device[] {
  const rows = (record.platformInfo as Record<string, unknown>[] | undefined) ?? []
  return rows.map((row) => {
    const lastSeenKey = LAST_SEEN_KEYS.find((key) => typeof row[key] === 'number')
    return {
      objectId: String(row.objectId ?? ''),
      platform: row.platform as string | undefined,
      hasPushToken: typeof row.push_token === 'string' && row.push_token !== '',
      pushToken: tokenTail(row.push_token),
      appVersion: row.app_version as string | undefined,
      osVersion: row.os_version as string | undefined,
      model: [row.make, row.model].filter(Boolean).join(' ') || undefined,
      lastSeen: lastSeenKey ? (row[lastSeenKey] as number) : undefined,
    }
  })
}

async function profile(client: CleverTapClient, lookup: Record<string, string>) {
  const body = await client.get(`/1/profile.json?${query(lookup)}`)
  return (body.record as Record<string, unknown> | null | undefined) ?? null
}

function lookupFrom(args: Args): Record<string, string> {
  const given = (['identity', 'email', 'objectId'] as const).filter((name) => string(args, name))
  if (given.length !== 1) throw new Error('Pass exactly one of identity, email or objectId.')
  return { [given[0]]: requireString(args, given[0]) }
}

const yyyymmdd = (date: Date) =>
  Number(`${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`)

// Newest App Launched per objectId over the last few days. The Events API has no
// per-user filter, so this pages the project's events and filters here.
async function latestLaunches(client: CleverTapClient, objectIds: Set<string>) {
  const to = new Date()
  const from = new Date(to.getTime() - EVENT_LOOKBACK_DAYS * 24 * 60 * 60 * 1000)
  let start: Record<string, unknown>
  try {
    start = await client.post(`/1/events.json?${query({ batch_size: 5000 })}`, {
      event_name: 'App Launched',
      from: yyyymmdd(from),
      to: yyyymmdd(to),
    })
  } catch (error) {
    if (error instanceof CleverTapError && error.code === 2) return { notReady: true, latest: new Map<string, number>() }
    throw error
  }
  const latest = new Map<string, number>()
  let cursor = start.cursor as string | undefined
  for (let page = 0; cursor && page < EVENT_PAGE_LIMIT; page++) {
    let body: Record<string, unknown>
    try {
      body = await client.get(`/1/events.json?${query({ cursor })}`)
    } catch (error) {
      if (error instanceof CleverTapError && error.code === 2) return { notReady: true, latest }
      throw error
    }
    for (const record of (body.records as Record<string, unknown>[] | undefined) ?? []) {
      const objectId = String((record.profile as Record<string, unknown> | undefined)?.objectId ?? '')
      const ts = Number(record.ts)
      if (objectIds.has(objectId) && ts > (latest.get(objectId) ?? 0)) latest.set(objectId, ts)
    }
    cursor = body.next_cursor as string | undefined
  }
  return { notReady: false, latest }
}

const findDevices: Tool = {
  name: 'find_devices',
  readOnly: true,
  description:
    "List a TEST-project profile's devices and pick the newest install. Every reinstall makes a new objectId and retires the old token, so always target the newest one. Pass exactly one of identity, email or objectId.",
  inputSchema: {
    type: 'object',
    properties: {
      identity: { type: 'string' },
      email: { type: 'string' },
      objectId: { type: 'string' },
    },
    additionalProperties: false,
  },
  async run(client, args) {
    const record = await profile(client, lookupFrom(args))
    if (!record) return { found: false, hint: 'No profile. The same login can map to more than one identity; try the email or the other identity.' }
    const devices = devicesOf(record)
    const withToken = devices.filter((device) => device.hasPushToken)

    let newest: Device | undefined
    let source: string
    if (devices.some((device) => device.lastSeen !== undefined)) {
      newest = [...withToken].sort((a, b) => (b.lastSeen ?? 0) - (a.lastSeen ?? 0))[0]
      source = 'per-device last-seen field in profile.json'
    } else {
      const { notReady, latest } = await latestLaunches(client, new Set(devices.map((device) => device.objectId)))
      newest = [...withToken]
        .filter((device) => latest.has(device.objectId))
        .sort((a, b) => (latest.get(b.objectId) ?? 0) - (latest.get(a.objectId) ?? 0))[0]
      for (const device of devices) device.lastAppLaunched = latest.get(device.objectId)
      source = notReady
        ? 'Events API not ready yet (code 2)'
        : `latest App Launched in the last ${EVENT_LOOKBACK_DAYS} days`
    }

    return {
      found: true,
      identity: record.identity,
      email: record.email,
      devices,
      newest: newest?.objectId,
      newestSource: source,
      ...(newest ? {} : { hint: 'Could not tell which install is newest. Show the devices to the user and ask which one is the phone.' }),
    }
  },
}

const previewPush: Tool = {
  name: 'preview_push',
  readOnly: true,
  description:
    'Prepare a test push to one TEST-project objectId and return a summary plus a previewId. Show the summary to the user before calling send_push. Nothing is sent here.',
  inputSchema: {
    type: 'object',
    properties: {
      objectId: { type: 'string', description: 'Target install, normally find_devices.newest.' },
      build: {
        type: 'string',
        enum: Object.keys(BUILDS),
        description: 'debug = NinetyNineDev (APNs sandbox); dev = NinetyNineAdhoc / TestFlight (APNs production).',
      },
      title: { type: 'string' },
      body: { type: 'string' },
      deepLink: { type: 'string', description: 'URL opened on tap.' },
      keyValues: { type: 'object', additionalProperties: { type: 'string' }, description: 'Custom iOS payload keys.' },
    },
    required: ['objectId', 'build', 'title', 'body'],
    additionalProperties: false,
  },
  async run(client, args) {
    const objectId = requireString(args, 'objectId')
    const build = requireString(args, 'build') as Build
    if (!(build in BUILDS)) throw new Error(`build must be one of ${Object.keys(BUILDS).join(', ')}`)
    const deepLink = string(args, 'deepLink')
    if (deepLink) new URL(deepLink)
    const keyValues = (args.keyValues ?? {}) as Record<string, string>
    const reserved = Object.keys(keyValues).filter((key) => RESERVED_KEYS.has(key))
    if (reserved.length) throw new Error(`Set ${reserved.join(', ')} through deepLink, not keyValues.`)

    const record = await profile(client, { objectId })
    if (!record) throw new Error(`No TEST-project profile has objectId ${objectId}.`)
    const device = devicesOf(record).find((entry) => entry.objectId === objectId)
    if (!device?.hasPushToken) throw new Error(`objectId ${objectId} has no push token; run find_devices and pick an install that has one.`)

    // deep_link is the documented field; wzrk_dl is what the iOS SDK reads, so both are set.
    const ios: Record<string, string> = { 'mutable-content': 'true', ...keyValues }
    if (deepLink) Object.assign(ios, { deep_link: deepLink, wzrk_dl: deepLink })
    const payload = {
      to: { objectId: [objectId] },
      tag_group: 'mcp-test-push',
      respect_frequency_caps: false,
      content: { title: requireString(args, 'title'), body: requireString(args, 'body'), platform_specific: { ios } },
    }

    for (const [id, preview] of previews) if (preview.expiresAt < Date.now()) previews.delete(id)
    const previewId = randomBytes(4).toString('hex')
    previews.set(previewId, { objectId, payload, expiresAt: Date.now() + PREVIEW_LIFETIME_MS })

    return {
      previewId,
      expiresInMinutes: PREVIEW_LIFETIME_MS / 60_000,
      target: { identity: record.identity, objectId, model: device.model, appVersion: device.appVersion, pushToken: device.pushToken },
      build: { name: build, ...BUILDS[build] },
      title: payload.content.title,
      body: payload.content.body,
      deepLink,
      keyValues,
    }
  },
}

const sendPush: Tool = {
  name: 'send_push',
  readOnly: false,
  description:
    'Send a push that preview_push prepared. Only call after the user has seen the preview summary and agreed. Each previewId sends once.',
  inputSchema: {
    type: 'object',
    properties: { previewId: { type: 'string' } },
    required: ['previewId'],
    additionalProperties: false,
  },
  async run(client, args) {
    const previewId = requireString(args, 'previewId')
    const preview = previews.get(previewId)
    previews.delete(previewId)
    if (!preview || preview.expiresAt < Date.now()) throw new Error('Unknown, used or expired previewId; run preview_push again.')
    const body = await client.post('/1/send/push.json', preview.payload)
    const sentAt = Math.floor(Date.now() / 1000)
    lastSentAt.set(preview.objectId, sentAt)
    return {
      status: body.status,
      message: body.message,
      objectId: preview.objectId,
      sentAt,
      note: 'CleverTap only queues the send; it never reports per-device APNs results. Use check_delivery after the user looks at the phone.',
    }
  },
}

const checkDelivery: Tool = {
  name: 'check_delivery',
  readOnly: true,
  description:
    "Check whether an install reported Notification Viewed / Clicked since a send. Defaults to the last send_push to that objectId in this session.",
  inputSchema: {
    type: 'object',
    properties: {
      objectId: { type: 'string' },
      since: { type: 'number', description: 'Unix seconds; defaults to the last send to this objectId.' },
    },
    required: ['objectId'],
    additionalProperties: false,
  },
  async run(client, args) {
    const objectId = requireString(args, 'objectId')
    const since = typeof args.since === 'number' ? args.since : lastSentAt.get(objectId)
    if (since === undefined) throw new Error('No send recorded for this objectId in this session; pass since.')
    const record = await profile(client, { objectId })
    if (!record) throw new Error(`No TEST-project profile has objectId ${objectId}.`)
    const events = (record.events as Record<string, { count?: number; last_seen?: number }> | undefined) ?? {}
    const status = (name: string) => {
      const event = events[name]
      return { count: event?.count ?? 0, lastSeen: event?.last_seen, sinceSend: (event?.last_seen ?? 0) >= since }
    }
    const viewed = status('Notification Viewed')
    const clicked = status('Notification Clicked')
    return {
      since,
      viewed,
      clicked,
      ...(viewed.sinceSend || clicked.sinceSend
        ? {}
        : {
            likelyCauses: [
              'Profile events can lag by minutes; check again before concluding.',
              'Not the newest install: a reinstall retired this token (APNs 410). Re-run find_devices.',
              'APNs mode mismatch: debug builds need sandbox, dev/TestFlight need production (BadDeviceToken).',
              'Notifications disabled for the app on the device, or the phone is offline.',
              'The real APNs reason is only in the dashboard: Campaigns → the mcp-test-push send → Stats → Errors.',
            ],
          }),
    }
  },
}

export const tools: Tool[] = [findDevices, previewPush, sendPush, checkDelivery]

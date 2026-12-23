export interface AppliedWrite {
  method: string
  path: string
  body?: unknown
  bodyFile?: string
  summary?: string
  step?: string
}

const HELPER = /asc\.mts['"]?(?=\s|$)/g
const SHELL_BREAKS = new Set([';', '&', '|', '\n'])
const READ_METHOD = 'GET'
const SHOWN_IDS = 3
const SHOWN_VALUE_LENGTH = 80

const RESOURCE_LABELS: Record<string, string> = {
  ageRatingDeclarations: 'age rating declaration',
  appScreenshotSets: 'screenshot set',
  appScreenshots: 'screenshot',
  appPreviewSets: 'app preview set',
  appPreviews: 'app preview',
  appStoreReviewDetails: 'App Review details',
  appStoreVersionLocalizations: 'version localization',
  appStoreVersionPhasedReleases: 'phased release',
  appStoreVersionReleaseRequests: 'release request',
  appStoreVersions: 'App Store version',
  apps: 'app',
  betaAppReviewSubmissions: 'beta review submission',
  betaBuildLocalizations: 'beta build notes',
  betaGroups: 'TestFlight group',
  betaTesters: 'TestFlight tester',
  builds: 'build',
  bundleIdCapabilities: 'bundle ID capability',
  bundleIds: 'bundle ID',
  certificates: 'certificate',
  ciBuildRuns: 'Xcode Cloud build',
  ciWorkflows: 'Xcode Cloud workflow',
  devices: 'device',
  profiles: 'provisioning profile',
  reviewSubmissionItems: 'review submission item',
  reviewSubmissions: 'App Review submission',
}

const VERBS: Record<string, string> = { POST: 'Create', PATCH: 'Change', PUT: 'Replace', DELETE: 'Delete' }
const RELATIONSHIP_VERBS: Record<string, string> = { POST: 'Add', PATCH: 'Replace', DELETE: 'Remove' }
const SPECIAL_ACTIONS: Record<string, string> = { 'POST ciBuildRuns': 'Start an Xcode Cloud build' }

export function bashCommand(input: Record<string, unknown>): string | null {
  const toolInput = input.tool_input
  if (input.tool_name !== 'Bash' || typeof toolInput !== 'object' || toolInput === null) return null
  const command = (toolInput as Record<string, unknown>).command
  return typeof command === 'string' ? command : null
}

export function appliedWrites(command: string): AppliedWrite[] {
  const starts = [...command.matchAll(HELPER)].map((match) => match.index + match[0].length)
  return starts.flatMap((start, index) => {
    const words = shellWords(command.slice(start, starts[index + 1] ?? command.length))
    if (!words.includes('--apply')) return []
    const write = describedWrite(words)
    return write.method === READ_METHOD ? [] : [write]
  })
}

function describedWrite(words: readonly string[]): AppliedWrite {
  const positional: string[] = []
  const write: AppliedWrite = { method: '?', path: '?' }
  for (let index = 0; index < words.length; index++) {
    const word = words[index]
    const value = words[index + 1]
    if (word === '--body-json' && value !== undefined) write.body = parsedJson(words[++index])
    else if (word === '--body' && value !== undefined) write.bodyFile = words[++index]
    else if (word === '--summary' && value !== undefined) write.summary = words[++index]
    else if (word === '--step' && value !== undefined) write.step = words[++index]
    else if (word === '--content-file' && value !== undefined) index++
    else if (!word.startsWith('--')) positional.push(word)
  }
  write.method = (positional[0] ?? '?').toUpperCase()
  write.path = positional[1] ?? '?'
  return write
}

function parsedJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

function shellWords(text: string): string[] {
  const words: string[] = []
  let word = ''
  let inWord = false
  let quote: string | null = null
  for (let index = 0; index < text.length; index++) {
    const char = text[index]
    if (quote !== null) {
      if (char === quote) quote = null
      else if (char === '\\' && quote === '"' && index + 1 < text.length) word += text[++index]
      else word += char
    } else if (char === "'" || char === '"') {
      quote = char
      inWord = true
    } else if (char === '\\' && index + 1 < text.length) {
      word += text[++index]
      inWord = true
    } else if (char === ' ' || char === '\t' || SHELL_BREAKS.has(char)) {
      if (inWord) words.push(word)
      word = ''
      inWord = false
      if (SHELL_BREAKS.has(char)) break
    } else {
      word += char
      inWord = true
    }
  }
  if (inWord) words.push(word)
  return words
}

export function action(method: string, path: string): string {
  const [type = '?', id, relationshipsKeyword, relationship] = path.replace(/^https?:\/\/[^/]+/, '').replace(/\?.*$/, '').split('/').slice(2)
  const label = RESOURCE_LABELS[type] ?? type
  if (relationshipsKeyword === 'relationships' && relationship !== undefined) {
    const verb = RELATIONSHIP_VERBS[method] ?? method
    const preposition = method === 'DELETE' ? 'from' : method === 'PATCH' ? 'of' : 'to'
    return `${verb} ${relationship} ${preposition} ${label} ${id}`
  }
  const special = SPECIAL_ACTIONS[`${method} ${type}`]
  if (special !== undefined) return special
  return `${VERBS[method] ?? method} ${label}${id === undefined ? '' : ` ${id}`}`
}

export function fields(method: string, body: unknown): string[] {
  const data = (body as { data?: unknown } | undefined)?.data
  if (Array.isArray(data)) return [linkedItems(data)]
  if (typeof data !== 'object' || data === null) return []
  const resource = data as { attributes?: Record<string, unknown>; relationships?: Record<string, unknown> }
  const replacesList = (value: unknown) => method === 'PATCH' && Array.isArray(value)
  const field = (name: string, value: unknown, shown: string | null) =>
    `${name}${shown === null ? '' : ` = ${shown}`}${replacesList(value) ? ' (replaces the whole list)' : ''}`
  return [
    ...Object.entries(resource.attributes ?? {}).map(([key, value]) => field(`attributes.${key}`, value, shownValue(value))),
    ...Object.entries(resource.relationships ?? {}).map(([key, value]) => {
      const linked = (value as { data?: unknown } | undefined)?.data
      return field(`relationships.${key}`, linked, shownLink(linked))
    }),
  ]
}

function shownValue(value: unknown): string | null {
  if (Array.isArray(value)) return value.every(isScalar) ? (value.length === 0 ? '[]' : clipped(value.join(', '))) : null
  return isScalar(value) ? clipped(String(value)) : null
}

function shownLink(linked: unknown): string | null {
  if (Array.isArray(linked)) return linkedItems(linked)
  if (typeof linked !== 'object' || linked === null) return linked === null ? 'none' : null
  return String((linked as { id?: unknown }).id ?? '?')
}

function isScalar(value: unknown): value is string | number | boolean {
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
}

function clipped(text: string): string {
  return text.length > SHOWN_VALUE_LENGTH ? `${text.slice(0, SHOWN_VALUE_LENGTH - 1)}…` : text
}

function linkedItems(items: readonly unknown[]): string {
  const ids = items.map((item) => String((item as { id?: unknown } | undefined)?.id ?? '?'))
  const shown = ids.slice(0, SHOWN_IDS).join(', ')
  const more = ids.length > SHOWN_IDS ? `, +${ids.length - SHOWN_IDS} more` : ''
  return `${ids.length} item${ids.length === 1 ? '' : 's'} (${shown}${more})`
}

export function promptText(write: AppliedWrite, readBodyFile: (path: string) => string | null): string {
  const step = write.step === undefined ? '' : ` — step ${write.step.replace('/', ' of ')}`
  const lines = [`App Store Connect write${step}`, action(write.method, write.path)]
  const bodyText = write.bodyFile === undefined ? undefined : readBodyFile(write.bodyFile)
  const body = write.bodyFile === undefined ? write.body : bodyText == null ? undefined : parsedJson(bodyText)
  const touched = fields(write.method, body)
  if (write.bodyFile !== undefined && body === undefined) lines.push(`Fields: could not read the body file ${write.bodyFile}`)
  else if (touched.length > 0) lines.push('Fields:', ...touched.map((item) => `  ${item}`))
  if (write.summary !== undefined) lines.push(`Claude says: ${write.summary}`)
  return lines.join('\n')
}

export function askOutput(prompts: readonly string[]): string {
  return JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'ask',
      permissionDecisionReason: prompts.join('\n\n'),
    },
  })
}

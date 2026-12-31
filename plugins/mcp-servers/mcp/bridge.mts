import type { RemoteService } from './services.mts'

type Id = string | number

export interface Message {
  jsonrpc?: string
  id?: Id | null
  method?: string
  params?: unknown
  result?: { protocolVersion?: string }
  error?: { code: number; message: string }
}

const REQUEST_FAILED = -32000
const ERROR_DETAIL_LIMIT = 300

const isRequest = (message: Message): message is Message & { id: Id } =>
  message.method !== undefined && message.id !== undefined && message.id !== null

async function* sseMessages(body: ReadableStream<Uint8Array>): AsyncGenerator<Message> {
  const decoder = new TextDecoder()
  let pending = ''
  for await (const chunk of body) {
    pending += decoder.decode(chunk, { stream: true })
    const events = pending.split(/\r?\n\r?\n/)
    pending = events.pop() ?? ''
    for (const event of events) {
      const data = event
        .split(/\r?\n/)
        .filter((line) => line.startsWith('data:'))
        .map((line) => line.slice('data:'.length).trimStart())
        .join('\n')
      if (data) yield JSON.parse(data) as Message
    }
  }
}

async function* responseMessages(response: Response): AsyncGenerator<Message> {
  if (response.status === 202 || !response.body) return
  if (response.headers.get('content-type')?.includes('text/event-stream')) {
    yield* sseMessages(response.body)
    return
  }
  const text = await response.text()
  if (text) yield JSON.parse(text) as Message
}

export class Bridge {
  private sessionId?: string
  private protocolVersion?: string
  private initialize?: Message
  private renewal?: Promise<void>
  private readonly service: RemoteService
  private readonly key: string
  private readonly send: (message: Message) => void
  private readonly fetchImpl: typeof fetch

  constructor(service: RemoteService, key: string, send: (message: Message) => void, fetchImpl: typeof fetch = fetch) {
    this.service = service
    this.key = key
    this.send = send
    this.fetchImpl = fetchImpl
  }

  async forward(message: Message): Promise<void> {
    try {
      await this.exchange(message)
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error)
      if (isRequest(message)) this.send({ jsonrpc: '2.0', id: message.id, error: { code: REQUEST_FAILED, message: detail } })
      else console.error(detail)
    }
  }

  private async exchange(message: Message): Promise<void> {
    if (message.method === 'initialize') this.initialize = message
    const usedSession = this.sessionId
    let response = await this.post(message)
    if (response.status === 404 && usedSession) {
      await response.body?.cancel()
      await this.renewSession(usedSession)
      response = await this.post(message)
    }
    await this.requireSuccess(response)

    let answered = false
    for await (const received of responseMessages(response)) {
      if (isRequest(message) && received.method === undefined && received.id === message.id) {
        answered = true
        if (message.method === 'initialize') this.rememberSession(response, received)
      }
      this.send(received)
    }
    if (isRequest(message) && !answered) throw new Error(`${this.service.url} closed the connection before answering.`)
  }

  private renewSession(expired: string): Promise<void> {
    if (this.sessionId !== expired) return this.renewal ?? Promise.resolve()
    this.renewal = this.openSession()
    return this.renewal
  }

  private async openSession(): Promise<void> {
    this.sessionId = undefined
    this.protocolVersion = undefined
    const response = await this.post(this.initialize!)
    await this.requireSuccess(response)
    for await (const received of responseMessages(response)) {
      if (received.id === this.initialize!.id) this.rememberSession(response, received)
    }
    const acknowledged = await this.post({ jsonrpc: '2.0', method: 'notifications/initialized' })
    await this.requireSuccess(acknowledged)
    await acknowledged.body?.cancel()
  }

  private rememberSession(response: Response, initialized: Message): void {
    this.sessionId = response.headers.get('mcp-session-id') ?? undefined
    this.protocolVersion = initialized.result?.protocolVersion
  }

  private async requireSuccess(response: Response): Promise<void> {
    if (response.ok) return
    const detail = (await response.text()).slice(0, ERROR_DETAIL_LIMIT)
    throw new Error(`${this.service.url} answered ${response.status}: ${detail}`)
  }

  private post(message: Message): Promise<Response> {
    return this.fetchImpl(this.service.url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
        authorization: `Bearer ${this.key}`,
        ...(this.sessionId ? { 'mcp-session-id': this.sessionId } : {}),
        ...(this.protocolVersion ? { 'mcp-protocol-version': this.protocolVersion } : {}),
      },
      body: JSON.stringify(message),
    })
  }
}

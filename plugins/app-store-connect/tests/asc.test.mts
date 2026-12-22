import assert from 'node:assert/strict'
import { test } from 'node:test'
import { API_ORIGIN } from '../mcp/asc.mts'
import { UsageError, describeDryRun, describeErrors, parseArguments, requestUrl, run, type Io } from '../scripts/asc.mts'

const submissionBody = { data: { type: 'reviewSubmissions', relationships: { app: { data: { type: 'apps', id: '123' } } } } }

function recordingIo(overrides: Partial<Io> = {}) {
  const printed: string[] = []
  const calls: { url: string; init: RequestInit }[] = []
  const io: Io = {
    fetchImpl: (async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(url), init: init ?? {} })
      return new Response('{"data":[]}', { status: 200 })
    }) as typeof fetch,
    authorization: () => 'Bearer fake-token',
    print: (line) => printed.push(line),
    readFile: () => JSON.stringify(submissionBody),
    fileExists: () => false,
    writeNewFile: () => assert.fail('no file should be written'),
    ...overrides,
  }
  return { io, printed, calls }
}

test('parses method, path and inline body', () => {
  const parsed = parseArguments(['post', '/v1/reviewSubmissions', '--body-json', JSON.stringify(submissionBody)])
  assert.equal(parsed.method, 'POST')
  assert.equal(parsed.path, '/v1/reviewSubmissions')
  assert.deepEqual(parsed.body, submissionBody)
  assert.equal(parsed.apply, false)
})

test('reads the body from a file and records --apply', () => {
  const parsed = parseArguments(['PATCH', '/v1/reviewSubmissions/1', '--body', 'body.json', '--apply'], () => '{"data":{}}')
  assert.deepEqual(parsed.body, { data: {} })
  assert.equal(parsed.apply, true)
})

test('rejects bad usage', () => {
  assert.throws(() => parseArguments(['GET']), UsageError)
  assert.throws(() => parseArguments(['TRACE', '/v1/apps']), /unsupported method/)
  assert.throws(() => parseArguments(['GET', '/v1/apps', '--body-json', '{}']), /GET takes no body/)
  assert.throws(() => parseArguments(['POST', '/v1/x', '--body-json', '{', '--apply']), /not valid JSON/)
  assert.throws(() => parseArguments(['POST', '/v1/x', '--body', 'a.json', '--body-json', '{}']), /not both/)
  assert.throws(() => parseArguments(['POST', '/v1/x', '--frobnicate']), /unknown option/)
  assert.throws(() => parseArguments(['POST', '/v1/x', '--body']), /needs a value/)
})

test('builds the URL from a path or a links.next URL, and refuses other hosts', () => {
  assert.equal(requestUrl('/v1/apps?limit=1', API_ORIGIN), `${API_ORIGIN}/v1/apps?limit=1`)
  assert.equal(requestUrl(`${API_ORIGIN}/v1/apps?cursor=abc`, API_ORIGIN), `${API_ORIGIN}/v1/apps?cursor=abc`)
  assert.throws(() => requestUrl('https://example.com/v1/apps', API_ORIGIN), /refusing to send the token/)
  assert.throws(() => requestUrl('apps', API_ORIGIN), /must start with/)
})

test('dry run lists method, full URL and body', () => {
  const request = parseArguments(['POST', '/v1/reviewSubmissions', '--body-json', JSON.stringify(submissionBody)])
  const lines = describeDryRun(request, `${API_ORIGIN}/v1/reviewSubmissions`)
  assert.equal(lines[0], `dry run: POST ${API_ORIGIN}/v1/reviewSubmissions`)
  assert.deepEqual(JSON.parse(lines[1]), submissionBody)
  assert.equal(lines.at(-1), 'dry run: add --apply to send')
})

test('a POST without --apply prints the dry run and makes no request', async () => {
  const { io, printed, calls } = recordingIo()
  const code = await run(['POST', '/v1/reviewSubmissions', '--body', 'body.json'], io)
  assert.equal(code, 0)
  assert.equal(calls.length, 0)
  assert.match(printed[0], /^dry run: POST https:\/\/api\.appstoreconnect\.apple\.com\/v1\/reviewSubmissions$/)
  assert.match(printed.at(-1) ?? '', /add --apply to send/)
})

test('DELETE without --apply is also a dry run', async () => {
  const { io, calls } = recordingIo()
  assert.equal(await run(['DELETE', '/v1/betaGroups/1'], io), 0)
  assert.equal(calls.length, 0)
})

test('GET sends at once with the bearer token', async () => {
  const { io, printed, calls } = recordingIo()
  assert.equal(await run(['GET', '/v1/apps?limit=1'], io), 0)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].url, `${API_ORIGIN}/v1/apps?limit=1`)
  assert.equal(calls[0].init.method, 'GET')
  assert.equal((calls[0].init.headers as Record<string, string>).Authorization, 'Bearer fake-token')
  assert.deepEqual(JSON.parse(printed.join('\n')), { data: [] })
})

test('--apply sends the body and prints the status', async () => {
  const { io, printed, calls } = recordingIo()
  assert.equal(await run(['POST', '/v1/reviewSubmissions', '--body', 'body.json', '--apply'], io), 0)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].init.method, 'POST')
  assert.deepEqual(JSON.parse(String(calls[0].init.body)), submissionBody)
  assert.equal(printed[0], 'HTTP 200')
})

test('an error response prints Apple\'s detail and fails', async () => {
  const payload = { errors: [{ status: '409', code: 'STATE_ERROR', title: 'State', detail: 'The version is not editable.' }] }
  const { io, printed } = recordingIo({ fetchImpl: (async () => new Response(JSON.stringify(payload), { status: 409 })) as typeof fetch })
  assert.equal(await run(['PATCH', '/v1/appStoreVersions/1', '--body-json', '{}', '--apply'], io), 1)
  assert.deepEqual(printed, ['HTTP 409', 'STATE_ERROR: The version is not editable.'])
})

test('describeErrors falls back to the title', () => {
  assert.deepEqual(describeErrors({ errors: [{ code: 'X', title: 'Bad' }] }), ['X: Bad'])
  assert.deepEqual(describeErrors(undefined), [])
})

const certificateBytes = Buffer.from('fake certificate')
const certificate = {
  data: { type: 'certificates', id: 'c1', attributes: { name: 'Dist', certificateContent: certificateBytes.toString('base64') } },
}
const respondWith = (payload: unknown, status = 200) => (async () => new Response(JSON.stringify(payload), { status })) as typeof fetch

test('GET hides certificate and profile content, in lists and included resources', async () => {
  const profile = { type: 'profiles', id: 'p1', attributes: { name: 'Store', profileContent: 'cHJvZmlsZQ==' } }
  const { io, printed } = recordingIo({ fetchImpl: respondWith({ data: [certificate.data], included: [profile] }) })
  assert.equal(await run(['GET', '/v1/certificates'], io), 0)
  const output = printed.join('\n')
  assert.ok(!output.includes(certificate.data.attributes.certificateContent))
  assert.ok(!output.includes('cHJvZmlsZQ=='))
  assert.match(output, /"name": "Dist"/)
  assert.match(output, /--content-file/)
})

test('--content-file saves the decoded content and prints the path', async () => {
  const saved: { path: string; content: Buffer }[] = []
  const { io, printed } = recordingIo({
    fetchImpl: respondWith(certificate, 201),
    writeNewFile: (path, content) => saved.push({ path, content }),
  })
  assert.equal(await run(['POST', '/v1/certificates', '--body-json', '{}', '--content-file', 'dist.cer', '--apply'], io), 0)
  assert.deepEqual(saved, [{ path: 'dist.cer', content: certificateBytes }])
  assert.ok(printed.includes('saved the content to dist.cer'))
  assert.ok(!printed.join('\n').includes(certificate.data.attributes.certificateContent))
})

test('--content-file never sends a write when the file exists', async () => {
  const { io, calls } = recordingIo({ fileExists: () => true })
  assert.equal(await run(['POST', '/v1/certificates', '--body-json', '{}', '--content-file', 'dist.cer', '--apply'], io), 2)
  assert.equal(calls.length, 0)
})

test('--content-file fails when the response does not hold exactly one content', async () => {
  const { io, printed } = recordingIo({ fetchImpl: respondWith({ data: [certificate.data, certificate.data] }) })
  assert.equal(await run(['GET', '/v1/certificates', '--content-file', 'dist.cer'], io), 1)
  assert.match(printed.at(-1) ?? '', /nothing saved: the response holds 2 contents/)
})

test('usage errors exit 2 and print usage', async () => {
  const { io, printed, calls } = recordingIo()
  assert.equal(await run(['POST'], io), 2)
  assert.equal(calls.length, 0)
  assert.match(printed[0], /usage: node asc\.mts/)
})

test('reads --summary and --step and shows them in the dry run', () => {
  const parsed = parseArguments(['DELETE', '/v1/profiles/p1', '--summary', 'Delete the old profile', '--step', '2/3'])
  assert.equal(parsed.summary, 'Delete the old profile')
  assert.equal(parsed.step, '2/3')
  const lines = describeDryRun(parsed, `${API_ORIGIN}/v1/profiles/p1`)
  assert.ok(lines.includes('step: 2/3'))
  assert.ok(lines.includes('summary: Delete the old profile'))
})

test('rejects a --step that is not <n>/<total>', () => {
  assert.throws(() => parseArguments(['DELETE', '/v1/profiles/p1', '--step', 'two']), UsageError)
  assert.throws(() => parseArguments(['DELETE', '/v1/profiles/p1', '--summary']), UsageError)
})

import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { action, appliedWrites, askOutput, bashCommand, fields, promptText } from '../hooks/apply-guard.mts'

const HELPER = 'node /plugins/app-store-connect/skills/build/../../scripts/asc.mts'
const HOOK = fileURLToPath(new URL('../hooks/before-asc-apply.mts', import.meta.url))
const noFile = () => null

function runHook(stdin: string) {
  return spawnSync(process.execPath, [HOOK], { input: stdin, encoding: 'utf8' })
}

function hookInput(command: string, cwd = '/') {
  return JSON.stringify({ tool_name: 'Bash', tool_input: { command }, cwd })
}

test('finds an applied PATCH', () => {
  assert.deepEqual(appliedWrites(`${HELPER} PATCH /v1/ciWorkflows/abc --body body.json --apply`), [
    { method: 'PATCH', path: '/v1/ciWorkflows/abc', bodyFile: 'body.json' },
  ])
})

test('reads an inline JSON body, the summary and the step', () => {
  const command = `${HELPER} post '/v1/betaGroups' --body-json '{"data": {"type": "betaGroups"}}' --summary "Create the QA group" --step 1/2 --apply`
  assert.deepEqual(appliedWrites(command), [
    { method: 'POST', path: '/v1/betaGroups', body: { data: { type: 'betaGroups' } }, summary: 'Create the QA group', step: '1/2' },
  ])
})

test('ignores a dry run', () => {
  assert.deepEqual(appliedWrites(`${HELPER} DELETE /v1/certificates/abc`), [])
})

test('ignores a GET even with --apply', () => {
  assert.deepEqual(appliedWrites(`${HELPER} GET /v1/apps --apply`), [])
})

test('ignores commands that do not run the helper', () => {
  assert.deepEqual(appliedWrites('git apply --apply patch.diff'), [])
  assert.deepEqual(appliedWrites('cat asc.mts.bak && echo --apply'), [])
})

test('ignores --apply that belongs to the next command', () => {
  assert.deepEqual(appliedWrites(`${HELPER} POST /v1/devices && echo --apply`), [])
})

test('finds each applied write in a chained command', () => {
  const command = `${HELPER} GET /v1/apps && ${HELPER} DELETE /v1/profiles/p1 --apply; ${HELPER} POST /v1/devices`
  assert.deepEqual(appliedWrites(command), [{ method: 'DELETE', path: '/v1/profiles/p1' }])
})

test('finds the write when the helper path is quoted', () => {
  assert.deepEqual(appliedWrites(`node "/My Plugins/scripts/asc.mts" PATCH /v1/apps/1 --apply`), [
    { method: 'PATCH', path: '/v1/apps/1' },
  ])
})

test('names the action in plain words', () => {
  assert.equal(action('PATCH', '/v1/ciWorkflows/abc'), 'Change Xcode Cloud workflow abc')
  assert.equal(action('POST', '/v1/ciBuildRuns'), 'Start an Xcode Cloud build')
  assert.equal(action('DELETE', '/v1/profiles/p1'), 'Delete provisioning profile p1')
  assert.equal(action('POST', '/v1/betaGroups/g1/relationships/betaTesters'), 'Add betaTesters to TestFlight group g1')
  assert.equal(action('DELETE', '/v1/betaGroups/g1/relationships/builds'), 'Remove builds from TestFlight group g1')
  assert.equal(action('POST', 'https://api.appstoreconnect.apple.com/v1/unknownThings?x=1'), 'Create unknownThings')
})

test('lists touched fields and marks replaced lists', () => {
  const body = {
    data: {
      attributes: { actions: [], isEnabled: true },
      relationships: { xcodeVersion: { data: { type: 'ciXcodeVersions', id: 'x' } } },
    },
  }
  assert.deepEqual(fields('PATCH', body), ['attributes.actions = [] (replaces the whole list)', 'attributes.isEnabled = true', 'relationships.xcodeVersion = x'])
  assert.deepEqual(fields('POST', body), ['attributes.actions = []', 'attributes.isEnabled = true', 'relationships.xcodeVersion = x'])
})

test('shows the values a write sends, so the reviewer sees who and what', () => {
  const body = {
    data: {
      attributes: { email: 'tester@example.com', roles: ['DEVELOPER', 'MARKETING'], allAppsVisible: false, settings: { a: 1 } },
      relationships: { visibleApps: { data: [{ type: 'apps', id: '1' }, { type: 'apps', id: '2' }] }, build: { data: null } },
    },
  }
  assert.deepEqual(fields('POST', body), [
    'attributes.email = tester@example.com',
    'attributes.roles = DEVELOPER, MARKETING',
    'attributes.allAppsVisible = false',
    'attributes.settings',
    'relationships.visibleApps = 2 items (1, 2)',
    'relationships.build = none',
  ])
})

test('cuts a long value short', () => {
  const [field] = fields('PATCH', { data: { attributes: { whatsNew: 'x'.repeat(200) } } })
  assert.equal(field.length, 'attributes.whatsNew = '.length + 80)
  assert.ok(field.endsWith('…'))
})

test('counts linked items in a relationship body', () => {
  const data = ['a', 'b', 'c', 'd'].map((id) => ({ type: 'betaTesters', id }))
  assert.deepEqual(fields('POST', { data }), ['4 items (a, b, c, +1 more)'])
})

test('the prompt puts the facts first and the summary last, labelled', () => {
  const write = {
    method: 'PATCH',
    path: '/v1/ciWorkflows/abc',
    body: { data: { attributes: { actions: [] } } },
    summary: 'Drop the archive action',
    step: '2/3',
  }
  assert.equal(
    promptText(write, noFile),
    [
      'App Store Connect write — step 2 of 3',
      'Change Xcode Cloud workflow abc',
      'Fields:',
      '  attributes.actions = [] (replaces the whole list)',
      'Claude says: Drop the archive action',
    ].join('\n'),
  )
})

test('the prompt still has the facts without a summary or step', () => {
  assert.equal(promptText({ method: 'DELETE', path: '/v1/devices/d1' }, noFile), 'App Store Connect write\nDelete device d1')
})

test('the prompt says when the body file cannot be read', () => {
  assert.match(promptText({ method: 'PATCH', path: '/v1/apps/1', bodyFile: 'gone.json' }, noFile), /could not read the body file gone\.json/)
})

test('reads the command only from Bash input', () => {
  assert.equal(bashCommand({ tool_name: 'Bash', tool_input: { command: 'ls' } }), 'ls')
  assert.equal(bashCommand({ tool_name: 'Write', tool_input: { command: 'ls' } }), null)
})

test('asks, never denies', () => {
  assert.equal(JSON.parse(askOutput(['x'])).hookSpecificOutput.permissionDecision, 'ask')
})

test('the hook reads a body file relative to the session directory', () => {
  const dir = mkdtempSync(join(tmpdir(), 'apply-guard-'))
  writeFileSync(join(dir, 'body.json'), JSON.stringify({ data: { attributes: { name: 'QA' } } }))
  const result = runHook(hookInput(`${HELPER} PATCH /v1/betaGroups/g1 --body body.json --apply`, dir))
  const output = JSON.parse(result.stdout).hookSpecificOutput
  assert.equal(output.permissionDecision, 'ask')
  assert.equal(output.permissionDecisionReason, 'App Store Connect write\nChange TestFlight group g1\nFields:\n  attributes.name = QA')
})

test('the hook stays silent for other commands', () => {
  const result = runHook(hookInput('ls -la'))
  assert.equal(result.status, 0)
  assert.equal(result.stdout, '')
})

test('the hook asks when it cannot parse input that mentions an applied write', () => {
  const result = runHook('not json asc.mts POST --apply')
  assert.equal(JSON.parse(result.stdout).hookSpecificOutput.permissionDecision, 'ask')
})

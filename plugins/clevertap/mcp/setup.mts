#!/usr/bin/env node
// Stores the CleverTap TEST-project passcode in the login Keychain, then makes one
// test request. Run it yourself in a terminal; never through an agent.
//
//   node setup.mts                      store or replace the passcode, then test it
//   node setup.mts --identity <id>      also check what profile.json returns per device
//
// `security` prompts for the passcode itself (hidden input), so it never appears
// in argv, shell history or this process's output.

import { spawnSync } from 'node:child_process'
import { ACCOUNT_ID, CleverTapClient, DASHBOARD_ID, KEYCHAIN_SERVICE, SetupRequiredError, query } from './clevertap.mts'

function flag(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`)
  return index === -1 ? undefined : process.argv[index + 1]
}

async function main() {
  if (!process.stdin.isTTY) throw new Error('Run this in your own terminal, not through an agent: it prompts for the passcode.')

  console.log(`CleverTap passcode setup for the TEST project (${DASHBOARD_ID}, region sg1)`)
  console.log('Create a dedicated passcode first: dashboard → Settings → Passcode → name it "claude-mcp", expiry 90 days.')
  console.log('Paste it at the prompt below (input is hidden).\n')

  const stored = spawnSync(
    '/usr/bin/security',
    ['add-generic-password', '-U', '-T', '/usr/bin/security', '-s', KEYCHAIN_SERVICE, '-a', ACCOUNT_ID, '-l', 'CleverTap TEST passcode (claude-mcp)', '-w'],
    { stdio: 'inherit' },
  )
  if (stored.status !== 0) throw new Error(`security add-generic-password failed (exit ${stored.status}); nothing was saved.`)
  console.log(`\nSaved to the login Keychain (service ${KEYCHAIN_SERVICE}, account ${ACCOUNT_ID}).`)

  const client = new CleverTapClient()
  // Any identity works for an auth check: a wrong passcode is 401, an unknown identity is not.
  await client.get(`/1/profile.json?${query({ identity: 'mcp-setup-check' })}`)
  console.log('Connected to CleverTap: the passcode works.')

  const identity = flag('identity')
  if (identity) {
    const body = await client.get(`/1/profile.json?${query({ identity })}`)
    const record = body.record as { platformInfo?: Record<string, unknown>[] } | null
    const rows = record?.platformInfo ?? []
    const keys = [...new Set(rows.flatMap((row) => Object.keys(row)))].sort()
    console.log(record ? `Profile found: ${rows.length} device(s). Device fields: ${keys.join(', ')}` : 'No profile for that identity.')
  }

  console.log('\nRestart your agent session, then ask it to run find_devices once to confirm the tools can read the Keychain.')
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error)
  console.error(`\nSetup did not finish: ${message}`)
  if (!(error instanceof SetupRequiredError) && /CleverTap 40[13]/.test(message)) {
    console.error(`The passcode was saved but CleverTap rejected it. Check the passcode, or whether ${ACCOUNT_ID} is the project's API account ID (it may need the TEST- prefix), then run setup again.`)
  }
  process.exit(1)
})

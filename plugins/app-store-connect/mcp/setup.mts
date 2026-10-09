#!/usr/bin/env node
// Stores an App Store Connect API key where the MCP server (and Apple's altool)
// look for it, then makes one test request.
//
//   node setup.mts                       interactive
//   node setup.mts --issuer-id <id> --key-id <id> --key <path to .p8>
//   node setup.mts --individual --key-id <id> --key <path>   individual key (no issuer ID)
//
// Writes ~/.appstoreconnect/private_keys/AuthKey_<KEY_ID>.p8 (mode 600) and
// ~/.appstoreconnect/config.json (mode 600). Never prints the key.

import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { AscClient, CONFIG_DIR, CONFIG_PATH, KEYS_DIR, SetupRequiredError, readPrivateKey } from './asc.mts'

const KEY_ID = /^[A-Z0-9]{10}$/
const ISSUER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function flag(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`)
  return index === -1 ? undefined : process.argv[index + 1]
}

const expandHome = (path: string) => resolve(path.startsWith('~/') ? join(homedir(), path.slice(2)) : path)

function existingConfig(): Record<string, unknown> {
  try {
    return JSON.parse(readFileSync(CONFIG_PATH, 'utf8')) as Record<string, unknown>
  } catch {
    return {}
  }
}

async function main() {
  const prompt = process.stdin.isTTY ? createInterface({ input: process.stdin, output: process.stdout }) : undefined
  const ask = async (question: string, fallback?: string) => {
    if (!prompt) throw new Error(`Missing --${question.split(' ')[0].toLowerCase()} (no terminal to ask in)`)
    const answer = (await prompt.question(fallback ? `${question} [${fallback}]: ` : `${question}: `)).trim()
    return answer || fallback || ''
  }

  const previous = existingConfig()
  if (prompt) {
    console.log('App Store Connect API key setup')
    console.log('Find the IDs in App Store Connect → Users and Access → Integrations → App Store Connect API.')
    console.log('Team keys show an Issuer ID at the top of the page; individual keys have none (leave it empty).\n')
  }

  const individual = process.argv.includes('--individual')
  const issuerId = individual
    ? ''
    : (flag('issuer-id') ?? (await ask('Issuer ID (empty for an individual key)', previous.issuerId as string | undefined)))
  if (issuerId && !ISSUER_ID.test(issuerId)) throw new Error('The issuer ID should look like 57246542-96fe-1a63-e053-0824d011072a.')

  const keyId = (flag('key-id') ?? (await ask('Key ID', previous.keyId as string | undefined))).toUpperCase()
  if (!KEY_ID.test(keyId)) throw new Error('The key ID is 10 letters and digits, e.g. 2X9R4HXF34.')

  const destination = join(KEYS_DIR, `AuthKey_${keyId}.p8`)
  const downloaded = join(homedir(), 'Downloads', `AuthKey_${keyId}.p8`)
  const defaultSource = existsSync(destination) ? destination : existsSync(downloaded) ? downloaded : undefined
  const source = expandHome(flag('key') ?? (await ask('Path to the .p8 file', defaultSource)))
  if (!existsSync(source)) throw new Error(`${source} does not exist.`)
  readPrivateKey(source)

  mkdirSync(KEYS_DIR, { recursive: true, mode: 0o700 })
  chmodSync(CONFIG_DIR, 0o700)
  chmodSync(KEYS_DIR, 0o700)
  if (resolve(source) !== destination) {
    if (existsSync(destination) && readFileSync(destination, 'utf8') !== readFileSync(source, 'utf8')) {
      const replace = prompt ? (await ask(`${destination} exists with a different key. Replace it? (y/N)`)).toLowerCase() : 'n'
      if (replace !== 'y') throw new Error(`Kept the existing ${destination}; nothing changed.`)
    }
    copyFileSync(source, destination)
  }
  chmodSync(destination, 0o600)

  const config = { ...(issuerId ? { issuerId } : {}), keyId }
  writeFileSync(CONFIG_PATH, `${JSON.stringify(config, null, 2)}\n`, { mode: 0o600 })
  chmodSync(CONFIG_PATH, 0o600)
  prompt?.close()

  console.log(`\nSaved the key to ${destination}`)
  console.log(`Saved the IDs to ${CONFIG_PATH}`)

  const client = new AscClient({ issuerId: issuerId || undefined, keyId, privateKeyPath: destination })
  const body = await client.get('/v1/apps?limit=1&fields%5Bapps%5D=name')
  const total = (body.meta as { paging?: { total?: number } } | undefined)?.paging?.total
  console.log(`Connected to App Store Connect${total === undefined ? '' : `: ${total} app${total === 1 ? '' : 's'} visible to this key`}.`)
  if (resolve(source) !== destination) {
    console.log(`You can delete the original at ${source}; the copy above is what the tools use.`)
  }
  console.log('Restart your agent session so the app-store-connect tools pick up the key.')
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error)
  console.error(`\nSetup did not finish: ${message}`)
  if (!(error instanceof SetupRequiredError) && /App Store Connect 40[13]/.test(message)) {
    console.error('The files were saved; fix the IDs or key and run setup again.')
  }
  process.exit(1)
})

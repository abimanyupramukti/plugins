#!/usr/bin/env node
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { Bridge, type Message } from './bridge.mts'
import { localServices, readKey, remoteServices, type LocalService, type RemoteService } from './services.mts'

function runLocal(service: LocalService, key: string): void {
  const server = spawn(service.command, service.args, {
    stdio: 'inherit',
    env: { ...process.env, ...service.environment, [service.keyVariable]: key },
  })
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.on(signal, () => server.kill(signal))
  server.on('error', (error) => {
    console.error(error.message)
    process.exitCode = 1
  })
  server.on('exit', (code) => process.exit(code ?? 1))
}

async function runRemote(service: RemoteService, key: string): Promise<void> {
  const bridge = new Bridge(service, key, (message) => process.stdout.write(`${JSON.stringify(message)}\n`))
  for await (const line of createInterface({ input: process.stdin })) {
    if (!line.trim()) continue
    const message = JSON.parse(line) as Message
    const forwarded = bridge.forward(message)
    const expectsNoAnswer = message.method === undefined || message.id === undefined
    if (expectsNoAnswer) await forwarded
  }
}

async function main(): Promise<void> {
  const name = process.argv[2] ?? ''
  const local = localServices[name]
  const remote = remoteServices[name]
  if (local) runLocal(local, readKey(local))
  else if (remote) await runRemote(remote, readKey(remote))
  else throw new Error(`Unknown service "${name}". Use one of: ${[...Object.keys(localServices), ...Object.keys(remoteServices)].join(', ')}.`)
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exit(1)
})

import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

interface KeyedService {
  keyFile: string
}

export interface RemoteService extends KeyedService {
  url: string
}

export interface LocalService extends KeyedService {
  command: string
  args: string[]
  keyVariable: string
  environment: Record<string, string>
}

export const remoteServices: Record<string, RemoteService> = {
  linear: { keyFile: 'linear/key', url: 'https://mcp.linear.app/mcp' },
  panggil: { keyFile: 'panggil/key', url: 'https://panggil.net/mcp' },
}

export const localServices: Record<string, LocalService> = {
  figma: {
    keyFile: 'figma/token',
    command: 'npx',
    args: ['-y', 'figma-developer-mcp@0.13.3', '--stdio'],
    keyVariable: 'FIGMA_API_KEY',
    environment: { FRAMELINK_TELEMETRY: 'off' },
  },
}

export const keyPath = (service: KeyedService, home = homedir()) => join(home, '.config', service.keyFile)

export function readKey(service: KeyedService, home = homedir()): string {
  const path = keyPath(service, home)
  let key = ''
  try {
    key = readFileSync(path, 'utf8').trim()
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }
  if (!key) throw new Error(`No key found. Save it as one line in ${path}, then restart the agent session.`)
  return key
}

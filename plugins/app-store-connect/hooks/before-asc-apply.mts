import { readFileSync } from 'node:fs'
import { isAbsolute, join } from 'node:path'
import { appliedWrites, askOutput, bashCommand, promptText } from './apply-guard.mts'

const UNREADABLE_INPUT_PROMPT = 'App Store Connect write\nThe hook could not read this command. Check it before you approve.'

const chunks: Buffer[] = []
for await (const chunk of process.stdin) chunks.push(chunk as Buffer)
const raw = Buffer.concat(chunks).toString('utf8')

let input: Record<string, unknown> | null
try {
  input = JSON.parse(raw)
} catch {
  input = null
}

if (input === null) {
  if (raw.includes('asc.mts') && raw.includes('--apply')) process.stdout.write(askOutput([UNREADABLE_INPUT_PROMPT]))
} else {
  const command = bashCommand(input)
  const cwd = typeof input.cwd === 'string' ? input.cwd : process.cwd()
  const writes = command === null ? [] : appliedWrites(command)
  if (writes.length > 0) process.stdout.write(askOutput(writes.map((write) => promptText(write, (path) => readText(cwd, path)))))
}

function readText(cwd: string, path: string): string | null {
  try {
    return readFileSync(isAbsolute(path) ? path : join(cwd, path), 'utf8')
  } catch {
    return null
  }
}

import { resolve, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { mkdirSync, writeFileSync, renameSync, rmSync } from 'node:fs'
import { randomUUID } from 'node:crypto'

export const root = fileURLToPath(new URL('../../../', import.meta.url))
export function locations(home = process.env.ARMORY_HOME || root) {
  const base = resolve(home)
  return { home: base, data: join(base, 'data'), compiled: join(base, 'compiled-skills') }
}
export type Locations = ReturnType<typeof locations>

export class InputError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message)
  }
}

export function messageOf(e: unknown, fallback = '请求失败，请稍后再试') {
  return e instanceof InputError ? e.message : fallback
}

export function compact(s: string, limit = 220) {
  return s
    .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ')
    .replace(/\s+/gu, ' ')
    .trim()
    .slice(0, limit)
}

export function atomicText(dir: string, name: string, text: string) {
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const temp = join(dir, '.' + randomUUID() + '.tmp')
  try {
    writeFileSync(temp, text, { encoding: 'utf8', mode: 0o600, flag: 'wx' })
    renameSync(temp, join(dir, name))
  } finally {
    rmSync(temp, { force: true })
  }
}

// Copy a same-user database once. Never move or overwrite an existing library.
import { DatabaseSync, backup } from 'node:sqlite'
import { join, resolve } from 'node:path'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, renameSync, lstatSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { constants } from 'node:fs'
import assert from 'node:assert/strict'

if (process.platform !== 'win32' || !process.env.LOCALAPPDATA)
  throw new Error('请在 Windows 当前账户下运行')
const source = resolve(
  process.env.ARMORY_HOME || fileURLToPath(new URL('../', import.meta.url)),
  'data',
)
const folder = join(process.env.LOCALAPPDATA, 'AgentArmory', 'Library')
const dest = join(folder, 'data')
const file = 'armory.sqlite'
const regular = (path) => existsSync(path) && lstatSync(path).isFile()
if (!regular(join(source, file))) throw new Error('找不到源码版数据库')
if (existsSync(dest)) throw new Error('桌面版资料目录已经存在，已停止迁移，不会覆盖或合并')
mkdirSync(folder, { recursive: true, mode: 0o700 })
const stage = mkdtempSync(join(folder, '.import-'))
const old = new DatabaseSync(join(source, file), { readOnly: true })
try {
  await backup(old, join(stage, file))
} finally {
  old.close()
}
for (const name of ['settings.json', '.local-key']) {
  const from = join(source, name)
  if (regular(from)) copyFileSync(from, join(stage, name), constants.COPYFILE_EXCL)
}
const check = new DatabaseSync(join(stage, file), { readOnly: true })
let count
try {
  assert.equal(check.prepare('PRAGMA quick_check').get().quick_check, 'ok')
  count = check.prepare('SELECT COUNT(*) AS n FROM items').get().n
  assert.equal(count, check.prepare('SELECT COUNT(*) AS n FROM search').get().n)
  assert.equal(check.prepare('PRAGMA foreign_key_check').all().length, 0)
} finally {
  check.close()
}
if (existsSync(dest)) throw new Error('检测到新的桌面资料库，已停止迁移')
renameSync(stage, dest)
console.log('已复制 ' + count + ' 条收藏和对应配置，原资料保留。\n' + dest)

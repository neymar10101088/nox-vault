import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import {
  preview,
  type Candidate,
  type Entry,
  type EditedCard,
  type FinalStatus,
  type IngestResult,
  type Preview,
  type Status,
} from '@armory/shared'
import { compact, InputError, type Locations } from './common.js'
import { candidateName, cleanUrl, kindOf, uniqueKey, type Parsed } from './ingest.js'
import { compileCard, indexParts, tokens, topicsFor } from './semantics.js'
import { materialize, removeLocal } from './skills.js'
import { seedEntries } from './seeds.js'
import { canonical } from './triage.js'

const schema = `
PRAGMA busy_timeout=6000;
PRAGMA journal_mode=WAL;
PRAGMA foreign_keys=ON;
PRAGMA synchronous=NORMAL;
CREATE TABLE IF NOT EXISTS info(key TEXT PRIMARY KEY,value INTEGER NOT NULL);
INSERT OR IGNORE INTO info VALUES('version',0);
CREATE TABLE IF NOT EXISTS items(
 id TEXT PRIMARY KEY,
 status TEXT NOT NULL CHECK (status IN ('pending','verified','reference','rejected')),
 revision INTEGER NOT NULL,
 created TEXT NOT NULL,
 payload TEXT NOT NULL CHECK(json_valid(payload)),
 preview TEXT NOT NULL CHECK(json_valid(preview))
);
CREATE INDEX IF NOT EXISTS items_status ON items(status,created);
CREATE TABLE IF NOT EXISTS aliases(
 key TEXT PRIMARY KEY, item TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS alias_by_item ON aliases(item);
CREATE TABLE IF NOT EXISTS jobs(
 item TEXT PRIMARY KEY REFERENCES items(id) ON DELETE CASCADE,
 lease_until INTEGER NOT NULL DEFAULT 0,
 owner TEXT
);
CREATE VIRTUAL TABLE IF NOT EXISTS search USING fts5(
 id UNINDEXED, title, scenes, concepts, content, extras, tokenize='unicode61 remove_diacritics 2'
);
CREATE VIEW IF NOT EXISTS weapon_cards AS SELECT id, json_extract(payload,'$.name') AS name,
 json_extract(payload,'$.card.trigger_scenarios') AS trigger_scenarios,
 json_extract(payload,'$.card.capabilities') AS capabilities,
 json_extract(payload,'$.card.install_cmd') AS install_cmd,
 json_extract(payload,'$.card.run_cmd') AS run_cmd,
 json_extract(payload,'$.card.risk_level') AS risk_level,
 json_extract(payload,'$.card') AS card FROM items WHERE status='verified';
PRAGMA user_version=1;
`
export interface Claim {
  entry: Entry
  owner: string
}
function newEntry(c: Candidate): Entry {
  const createdAt = new Date().toISOString()
  const name = candidateName(c)
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 24)
    .replace(/^-|-$/g, '')
  const id = [slug, randomUUID().replaceAll('-', '').slice(0, 14)].filter(Boolean).join('-')
  const hasText = c.text !== c.url
  return {
    id,
    name,
    kind: kindOf(c.url),
    url: c.url,
    sourceText: c.text,
    origin: c.origin,
    status: 'pending',
    summary: hasText ? compact(c.text, 180) : '已加入本地队列，等待核对来源与可用性。',
    tags: [],
    score: null,
    manual: false,
    sample: false,
    comment: '等待验真',
    worker: 'waiting',
    evidence: { target: c.url || undefined, engine: 'waiting', notes: [], signals: [] },
    card: null,
    createdAt,
    updatedAt: createdAt,
    revision: 1,
  }
}
function parse<T>(field: unknown): T {
  return JSON.parse(String(field)) as T
}

export class Library {
  private db: DatabaseSync
  private owned = new Set<string>()
  constructor(
    private dirs: Locations,
    seed = true,
    readOnly = false,
  ) {
    if (readOnly) {
      this.db = new DatabaseSync(join(dirs.data, 'armory.sqlite'), {
        readOnly: true,
        enableDoubleQuotedStringLiterals: false,
      })
      this.db.exec('PRAGMA busy_timeout=3000; PRAGMA query_only=ON')
      return
    }
    mkdirSync(dirs.data, { recursive: true, mode: 0o700 })
    mkdirSync(dirs.compiled, { recursive: true, mode: 0o700 })
    this.db = new DatabaseSync(join(dirs.data, 'armory.sqlite'), {
      enableDoubleQuotedStringLiterals: false,
    })
    this.db.exec(schema)
    this.transaction(() => {
      const fresh = this.db.prepare("INSERT OR IGNORE INTO info VALUES ('seeded',1)").run()
      if (fresh.changes && seed) for (const row of seedEntries()) this.put(row)
      else
        for (const row of this.db
          .prepare("SELECT payload FROM items WHERE status='verified'")
          .iterate()) {
          materialize(dirs, parse<Entry>(row.payload))
        }
    })
  }
  private transaction<T>(work: () => T): T {
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const result = work()
      this.db.exec('COMMIT')
      return result
    } catch (e) {
      this.db.exec('ROLLBACK')
      throw e
    }
  }
  private changed() {
    this.db.exec("UPDATE info SET value=value+1 WHERE key='version'")
  }
  private byKey(key: string) {
    return this.db.prepare('SELECT item FROM aliases WHERE key=?').get(key)?.item as
      string | undefined
  }
  private alias(key: string, id: string) {
    this.db.prepare('INSERT OR IGNORE INTO aliases(key,item) VALUES(?,?)').run(key, id)
  }
  private put(e: Entry) {
    if ((e.status === 'verified') !== Boolean(e.card)) throw new Error('Invalid card state')
    this.db
      .prepare(
        `INSERT INTO items(id,status,revision,created,payload,preview) VALUES(?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET status=excluded.status,revision=excluded.revision,payload=excluded.payload,preview=excluded.preview`,
      )
      .run(e.id, e.status, e.revision, e.createdAt, JSON.stringify(e), JSON.stringify(preview(e)))
    this.alias(canonical(e), e.id)
    const p = indexParts(e)
    this.db.prepare('DELETE FROM search WHERE id=?').run(e.id)
    this.db
      .prepare('INSERT INTO search(id,title,scenes,concepts,content,extras) VALUES(?,?,?,?,?,?)')
      .run(e.id, p.title, p.scenes, p.concepts, p.content, p.extras)
    this.db.prepare('DELETE FROM jobs WHERE item=?').run(e.id)
    if (e.status === 'pending' && !e.sample)
      this.db.prepare('INSERT INTO jobs(item) VALUES(?)').run(e.id)
    materialize(this.dirs, e)
    this.changed()
    return e
  }
  get(id: string) {
    const row = this.db.prepare('SELECT payload FROM items WHERE id=?').get(id)
    if (row) return parse<Entry>(row.payload)
    const mapped = this.byKey('id:' + id)
    if (mapped)
      return parse<Entry>(
        this.db.prepare('SELECT payload FROM items WHERE id=?').get(mapped)?.payload,
      )
    throw new InputError('未找到该条目', 404)
  }
  ingest({ items, skipped }: Parsed): IngestResult {
    return this.transaction(() => {
      const ids = new Set<string>()
      let added = 0,
        duplicates = 0
      for (const c of items) {
        const existing = this.byKey(uniqueKey(c))
        if (existing) {
          const record = this.get(existing)
          if (record.sample) {
            const fresh = newEntry(c)
            this.put({
              ...fresh,
              id: record.id,
              revision: record.revision + 1,
              createdAt: record.createdAt,
            })
            added++
          } else duplicates++
          ids.add(existing)
        } else {
          const row = this.put(newEntry(c))
          added++
          ids.add(row.id)
        }
      }
      return { ids: [...ids], duplicates, skipped, added }
    })
  }
  get version() {
    return Number(this.db.prepare("SELECT value FROM info WHERE key='version'").get()?.value)
  }
  get queued() {
    return Number(this.db.prepare('SELECT COUNT(*) AS count FROM jobs').get()?.count)
  }
  githubCooldown(token: boolean, until?: number) {
    const name = token ? 'github_auth_until' : 'github_anon_until'
    if (until)
      this.db
        .prepare(
          'INSERT INTO info(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=max(value,excluded.value)',
        )
        .run(name, until)
    return Number(this.db.prepare('SELECT value FROM info WHERE key=?').get(name)?.value || 0)
  }
  list(query = '', status?: Status, limit = 5000): Preview[] {
    let rows
    const q = query.trim()
    if (!q) {
      rows = this.db
        .prepare(
          'SELECT preview FROM items WHERE (? IS NULL OR status=?) ORDER BY created DESC LIMIT ?',
        )
        .all(status ?? null, status ?? null, limit)
    } else {
      const expression = ftsQuery(q)
      const escaped = q.replace(/[\\%_]/g, '\\$&')
      if (expression) {
        rows = this.db
          .prepare(
            `SELECT i.preview FROM items i WHERE (? IS NULL OR status=?) AND
          (i.id IN (SELECT id FROM search WHERE search MATCH ?) OR
            (json_extract(i.preview,'$.name') || ' ' || coalesce(json_extract(i.preview,'$.url'),'') || ' ' ||
              json_extract(i.preview,'$.tags') || ' ' || json_extract(i.preview,'$.summary')) LIKE ? ESCAPE '\\') ORDER BY i.created DESC LIMIT ?`,
          )
          .all(status ?? null, status ?? null, expression, '%' + escaped + '%', limit)
      } else
        rows = this.db
          .prepare(
            `SELECT preview FROM items WHERE (? IS NULL OR status=?) AND
        (json_extract(preview,'$.name') || ' ' || coalesce(json_extract(preview,'$.url'),'') || ' ' ||
          json_extract(preview,'$.tags') || ' ' || json_extract(preview,'$.summary')) LIKE ? ESCAPE '\\' ORDER BY created DESC LIMIT ?`,
          )
          .all(status ?? null, status ?? null, '%' + escaped + '%', limit)
    }
    return rows.map((r) => parse<Preview>(r.preview))
  }
  ranked(task: string) {
    const match = ftsQuery(task, true)
    if (!match) return []
    return this.db
      .prepare(
        `SELECT i.payload, bm25(search,0,8,6,4,3,0) AS rank
      FROM search JOIN items i ON search.id=i.id
      WHERE search MATCH ? AND i.status='verified' ORDER BY rank LIMIT 60`,
      )
      .all(match)
      .map((row) => ({ entry: parse<Entry>(row.payload), rank: Number(row.rank) }))
  }
  editCard(id: string, expected: number, patch: EditedCard) {
    return this.transaction(() => {
      const current = this.get(id)
      if (
        current.id !== id ||
        current.revision !== expected ||
        !current.card ||
        current.status !== 'verified'
      )
        throw new InputError('条目已更新或未入库，请重新打开', 409)
      const { tags, ...edited } = patch
      const risk = edited.run_cmd
        ? 'external_code'
        : edited.install_cmd && edited.risk_level === 'read_only'
          ? 'dependencies'
          : edited.risk_level
      const card = { ...current.card, ...edited, risk_level: risk }
      if (current.card.install_cmd !== card.install_cmd || current.card.run_cmd !== card.run_cmd) {
        card.steps = [
          '确认项目来源、版本、命令和风险，等待本次明确授权。',
          card.install_cmd
            ? '在隔离目录中复核并按用户维护的安装示例准备依赖。'
            : '核对原始文档，未给出安装命令时不可擅自安装。',
          card.run_cmd
            ? '用非敏感样例核对运行命令与产物。'
            : '先查看来源中的使用说明，不猜测执行方式。',
        ]
      }
      return this.put({
        ...current,
        card,
        tags: [...new Set(tags)],
        edited: true,
        revision: current.revision + 1,
        updatedAt: new Date().toISOString(),
      })
    })
  }
  change(id: string, action: 'recheck' | FinalStatus, expected?: number, link?: string) {
    return this.transaction(() => {
      const e = this.get(id)
      if (e.id !== id || (expected !== undefined && e.revision !== expected))
        throw new InputError('条目已更新，请刷新后再试', 409)
      e.updatedAt = new Date().toISOString()
      e.revision++
      if (action === 'recheck') {
        if (link) {
          if (e.url && e.kind !== 'x') throw new InputError('该项目已有公开链接')
          const url = cleanUrl(link)
          if (!new URL(url).hostname.includes('.')) throw new InputError('请填写完整的公开链接')
          const known = this.byKey(uniqueKey({ url, text: '', origin: e.origin }))
          if (known && known !== id) throw new InputError('该链接已存在，请直接查找原项目', 409)
          e.url = url
          e.kind = kindOf(url)
          e.name = candidateName({ url, text: e.sourceText, origin: e.origin })
        }
        e.edited = false
        e.status = 'pending'
        e.worker = 'waiting'
        e.manual = false
        e.sample = false
        e.card = null
        e.score = null
        e.evidence = { target: e.url || undefined, engine: 'waiting', notes: [], signals: [] }
        e.comment = '已重新加入验真队列'
      } else {
        e.status = action
        e.manual = true
        e.worker = null
        if (action !== 'verified') e.edited = false
        if (e.score === null) e.comment = '手动指定状态，尚未取得自动评分'
        e.card = action === 'verified' ? e.card || compileCard(e) : null
      }
      return this.put(e)
    })
  }
  private remove(e: Entry) {
    this.db.prepare('DELETE FROM search WHERE id=?').run(e.id)
    this.db.prepare('DELETE FROM items WHERE id=?').run(e.id)
    removeLocal(this.dirs, e.id)
    this.changed()
  }
  delete(id: string, expected: number) {
    return this.transaction(() => {
      const e = this.get(id)
      if (e.revision !== expected || e.id !== id)
        throw new InputError('条目已更新，请刷新后再试', 409)
      this.remove(e)
    })
  }
  clearSamples() {
    return this.transaction(() => {
      const examples = this.db
        .prepare(
          "SELECT payload FROM items WHERE json_extract(payload,'$.sample')=1 AND json_extract(payload,'$.manual')=0 AND coalesce(json_extract(payload,'$.edited'),0)=0",
        )
        .all()
      for (const r of examples) this.remove(parse<Entry>(r.payload))
      return examples.length
    })
  }
  claim(only?: string): Claim | undefined {
    const now = Date.now()
    if (
      !this.db
        .prepare('SELECT 1 FROM jobs WHERE lease_until<=? AND (? IS NULL OR item=?) LIMIT 1')
        .get(now, only ?? null, only ?? null)
    )
      return
    return this.transaction(() => {
      const running = this.db
        .prepare('SELECT count(*) AS n FROM jobs WHERE lease_until>? AND owner IS NOT NULL')
        .get(now)
      if (Number(running?.n) >= 2) return
      const job = this.db
        .prepare(
          `SELECT j.item FROM jobs j JOIN items i ON j.item=i.id
        WHERE j.lease_until<=? AND (? IS NULL OR j.item=?) ORDER BY i.created,j.rowid LIMIT 1`,
        )
        .get(now, only ?? null, only ?? null)
      if (!job) return
      const entry = this.get(String(job.item))
      const owner = randomUUID()
      this.owned.add(owner)
      this.db
        .prepare('UPDATE jobs SET owner=?,lease_until=? WHERE item=?')
        .run(owner, Date.now() + 120000, entry.id)
      entry.worker = 'checking'
      this.db
        .prepare('UPDATE items SET payload=?,preview=? WHERE id=?')
        .run(JSON.stringify(entry), JSON.stringify(preview(entry)), entry.id)
      this.changed()
      return { entry, owner }
    })
  }
  finish(claim: Claim, result: Entry) {
    this.owned.delete(claim.owner)
    return this.transaction(() => {
      const { entry, owner } = claim
      const row = this.db
        .prepare(
          `SELECT 1 FROM jobs j JOIN items i ON i.id=j.item
        WHERE j.item=? AND j.owner=? AND i.status='pending' AND i.revision=?`,
        )
        .get(entry.id, owner, entry.revision)
      if (!row) return false
      const prev = this.byKey(canonical(result))
      if (prev && prev !== entry.id) {
        const older = this.get(prev)
        if (older.sample) {
          this.put({
            ...result,
            id: older.id,
            updatedAt: new Date().toISOString(),
            createdAt: older.createdAt,
            revision: older.revision + 1,
          })
        }
        this.db.prepare('UPDATE aliases SET item=? WHERE item=?').run(prev, entry.id)
        this.alias('id:' + entry.id, prev)
        this.remove(entry)
      } else {
        this.put({
          ...result,
          updatedAt: new Date().toISOString(),
          revision: entry.revision + 1,
          worker: null,
        })
      }
      return true
    })
  }
  close() {
    if (this.owned.size) {
      const release = this.db.prepare('UPDATE jobs SET lease_until=0, owner=NULL WHERE owner=?')
      for (const owner of this.owned) release.run(owner)
      this.owned.clear()
    }
    this.db.close()
  }
}

function ftsQuery(text: string, match = false) {
  const words = [...new Set([...tokens(text).slice(0, 64), ...(match ? topicsFor(text) : [])])]
  if (!words.length) return ''
  const or = words
    .map((t) => '"' + t.replaceAll('"', '""') + '"' + (/^[a-z0-9]{3,}$/.test(t) ? '*' : ''))
    .join(match ? ' OR ' : ' AND ')
  return match ? '{title scenes concepts content} : (' + or + ')' : or
}

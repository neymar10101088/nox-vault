import { t } from './i18n'
import type {
  Client,
  CodexStatus,
  EditedCard,
  Entry,
  FinalStatus,
  IngestResult,
  Match,
  Preferences,
  Preview,
  PublicSettings,
  SecretChanges,
  Setup,
  VisionTarget,
} from '@armory/shared'

let token: Promise<string> | undefined
async function call<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (method !== 'GET') {
    token ??= call<{ token: string }>('/session')
      .then((r) => r.token)
      .catch((e) => {
        token = undefined
        throw e
      })
    headers['X-Armory-Token'] = await token
    headers['Content-Type'] = 'application/json'
  }
  let r: Response
  try {
    r = await fetch('/api' + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
    })
  } catch {
    throw new Error(t('未能连接本地服务，请检查 Nox Vault 是否在运行'))
  }
  if (r.status === 403) token = undefined
  const data = await r.json()
  if (!r.ok) throw new Error(t(data.error) || t('请求失败，请重试'))
  return data as T
}
export type IngestKind = 'text' | 'batch' | 'bookmarks' | 'image' | 'ocr'
export type BoardData = { items: Preview[]; version: number; queued: number }
export const api = {
  board: (q: string) => call<BoardData>('/board?q=' + encodeURIComponent(q)),
  version: () => call<Omit<BoardData, 'items'>>('/version'),
  entry: (id: string) => call<Entry>('/entries/' + id),
  attach: (e: Entry, link: string) =>
    call<Entry>('/entries/' + e.id + '/recheck', 'POST', { link, revision: e.revision }),
  editCard: (e: Entry, card: EditedCard) =>
    call<Entry>('/entries/' + e.id + '/card', 'PUT', { card, revision: e.revision }),
  change: (e: Entry | Preview, action: FinalStatus | 'recheck') =>
    call<Entry>('/entries/' + e.id + '/' + (action === 'recheck' ? 'recheck' : 'status'), 'POST', {
      status: action,
      revision: e.revision,
    }),
  delete: (e: Entry) => call('/entries/' + e.id, 'DELETE', { revision: e.revision }),
  ingest: (kind: IngestKind, content: string, expected?: VisionTarget) =>
    call<IngestResult>('/ingest', 'POST', { kind, content, expected }),
  recall: (task: string) => call<{ matches: Match[] }>('/recall', 'POST', { task }),
  setup: (client: Client) => call<Setup>('/setup/' + client),
  settings: () => call<PublicSettings>('/settings'),
  codexStatus: () => call<CodexStatus>('/codex/status', 'POST', {}),
  save: (prefs: Preferences, secrets: SecretChanges) =>
    call<PublicSettings>('/settings', 'PUT', { ...prefs, secrets }),
  sync: (e: Entry, client: Client) =>
    call<{ file: string }>('/entries/' + e.id + '/sync', 'POST', { client, revision: e.revision }),
  clear: () => call<{ count: number }>('/samples', 'DELETE'),
}
export type Notify = (message: string, error?: boolean) => void
export const explain = (e: unknown) => (e instanceof Error ? e.message : t('操作失败，请稍后重试'))
export function fileText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error(t('无法读取图片文件')))
    reader.onload = () => resolve(String(reader.result))
    reader.readAsDataURL(file)
  })
}

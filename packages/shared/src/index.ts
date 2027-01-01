export const statuses = ['pending', 'verified', 'reference', 'rejected'] as const
export type Status = (typeof statuses)[number]
export type FinalStatus = Exclude<Status, 'pending'>
export const statusText: Record<Status, string> = {
  pending: '待验真',
  verified: '已入库',
  reference: '仅参考',
  rejected: '已淘汰',
}
export const clients = ['codex', 'claude', 'cursor'] as const
export type Client = (typeof clients)[number]
export const clientName: Record<Client, string> = {
  codex: 'Codex',
  claude: 'Claude Code',
  cursor: 'Cursor',
}
export const riskText = {
  read_only: '只读',
  dependencies: '需安装依赖',
  external_code: '执行外部代码',
}
export type Risk = keyof typeof riskText
export type EditedCard = Pick<
  WeaponCard,
  | 'trigger_scenarios'
  | 'capabilities'
  | 'input'
  | 'output'
  | 'install_cmd'
  | 'run_cmd'
  | 'risk_level'
> & { tags: string[] }
export type Origin = 'paste' | 'batch' | 'bookmark' | 'screenshot' | 'mcp' | 'sample'
export type Kind = 'github' | 'web' | 'x' | 'text'

export interface WeaponCard {
  trigger_scenarios: string[]
  capabilities: string[]
  input: string
  output: string
  install_cmd: string | null
  run_cmd: string | null
  risk_level: Risk
  steps: string[]
  precautions: string[]
}
export interface Assessment {
  via?: 'codex'
  summary: string
  critique: string
  support: 'supported' | 'partial' | 'exaggerated' | 'unknown'
  score: number
}
export interface Evidence {
  checkedAt?: string
  target?: string
  httpStatus?: number
  stars?: number
  forks?: number
  archived?: boolean
  lastCommit?: string
  ageDays?: number
  license?: string
  commercial?: string
  dependencies?: string[]
  complexity?: '低' | '中' | '高' | '未知'
  pricing?: string
  creditCard?: string
  priceEvidence?: string
  readme?: string
  excerpt?: string
  notes: string[]
  signals: string[]
  model?: Assessment
  engine: 'rules' | 'llm' | 'demo' | 'waiting'
}
export interface Entry {
  id: string
  url: string | null
  kind: Kind
  origin: Origin
  sourceText: string
  name: string
  summary: string
  status: Status
  score: number | null
  comment: string
  tags: string[]
  evidence: Evidence
  card: WeaponCard | null
  manual: boolean
  edited?: boolean
  sample: boolean
  createdAt: string
  updatedAt: string
  revision: number
  worker: 'waiting' | 'checking' | 'demo' | null
}
export type Preview = Omit<Entry, 'card' | 'evidence' | 'sourceText'> & {
  stars?: number
  forks?: number
  risk?: Risk
  engine: Evidence['engine']
}
export function preview(entry: Entry): Preview {
  const { sourceText: _text, card, evidence, ...data } = entry
  return {
    ...data,
    stars: evidence.stars,
    forks: evidence.forks,
    risk: card?.risk_level,
    engine: evidence.engine,
  }
}
export interface Candidate {
  url: string | null
  text: string
  origin: Origin
  name?: string
}
export interface IngestResult {
  ids: string[]
  duplicates: number
  skipped: number
  added: number
}
export interface Runbook {
  id: string
  name: string
  url: string | null
  status: 'verified'
  score: number | null
  sample: boolean
  manual: boolean
  checkedAt?: string
  warning: string
  card: WeaponCard
  approval_required: true
}
export interface Match extends Runbook {
  reasons: string[]
}
export interface ModelConfig {
  /** Absence remains the OpenAI-compatible API for saved 1.x settings. */
  cli?: 'codex'
  baseUrl: string
  model: string
  enabled: boolean
}
export type VisionTarget = Pick<ModelConfig, 'model' | 'baseUrl' | 'cli'>
export function visionTarget({ model, baseUrl, cli }: ModelConfig): VisionTarget {
  return { model, baseUrl, cli }
}
export function localVision(config?: ModelConfig) {
  return (
    !!config &&
    !config.cli &&
    ['127.0.0.1', 'localhost', '[::1]'].includes(new URL(config.baseUrl).hostname)
  )
}
export interface CodexStatus {
  state: 'ready' | 'missing' | 'signed-out' | 'api-key' | 'unsupported' | 'failed'
  version?: string
}
export interface Preferences {
  offline: boolean
  text: ModelConfig
  vision: ModelConfig
}
export type SecretKey = 'textKey' | 'visionKey' | 'githubToken'
export type SecretChanges = Partial<Record<SecretKey, string>>
export interface PublicSettings extends Preferences {
  credentials: Record<SecretKey, 'stored' | 'env' | 'missing'>
  storage: 'dpapi' | 'file'
  dataPath: string
  skillPath: string
}
export interface Setup {
  codexStatus?: { mcp: boolean; rules: boolean; skill: boolean }
  connectCommand?: string
  json: string
  toml: string
  cli: string | null
  configPath: string
  skillsPath: string
  command: string
  instructions: string
  platform: 'PowerShell' | 'Shell'
}
export const imageLimit = 8 * 1024 * 1024
export const batchLimit = 500
export const taskExamples = ['把一批 PDF 转成 Markdown', '自动化测试登录页面并截图']
export { presets } from './presets.js'
export * from './desktop.js'

export { englishRouting } from './routing.js'

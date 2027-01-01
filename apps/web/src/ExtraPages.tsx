import { t, warning, matchReason, englishMode } from './i18n'
import { useEffect, useState } from 'react'
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  CircleDot,
  CodeXml,
  Command,
  CornerDownLeft,
  CopyCheck,
  FileCode2,
  Globe,
  Layers,
  LockKeyhole,
  Monitor,
  ScanSearch,
  Search,
  ShieldCheck,
  Terminal,
} from 'lucide-react'
import {
  clientName,
  clients,
  taskExamples,
  englishRouting,
  type Client,
  type Match,
  type Setup,
} from '@armory/shared'
import { api, explain } from './api'
import { ProjectLogo } from './art'
import { Busy, CodeBox, Copy, Message } from './ui'
import { RunbookPanel } from './Detail'
import { Source } from './Board'

export function RecallPage({ open }: { open: (id: string) => void }) {
  const [task, setTask] = useState('')
  const [results, setResults] = useState<Match[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function run(value: string) {
    if (!value.trim() || busy) return
    setTask(value)
    setBusy(true)
    setError('')
    try {
      setResults((await api.recall(value)).matches)
    } catch (e) {
      setError(explain(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="secondary-page recall-page">
      <div className="page-heading">
        <div className="page-icon">
          <ScanSearch />
        </div>
        <h1>{t('任务召回')}</h1>
        <p>{t('描述你要完成的工作，预览 Agent 会优先推荐的 1–3 个已入库工具。')}</p>
      </div>
      <div className="surface recall-input">
        <textarea
          className="field area"
          aria-label={t('任务描述')}
          rows={4}
          placeholder={t('例如，批量把项目资料里的 PDF 和 Word 转成 Markdown…')}
          value={task}
          maxLength={3000}
          onChange={(e) => {
            setTask(e.target.value)
            setResults(null)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              void run(task)
            }
          }}
        />
        <div className="recall-actions">
          <small>
            <LockKeyhole size={14} />
            {t('仅本地检索 · 不调用模型')}
          </small>
          <button
            className="primary"
            disabled={!task.trim() || busy}
            onClick={() => void run(task)}
          >
            <Search size={16} />
            {t('匹配工具')}
            <CornerDownLeft size={14} />
          </button>
        </div>
      </div>
      {error && <Message error>{error}</Message>}
      {busy ? (
        <Busy />
      ) : results === null ? (
        <section className="examples">
          <h3>{t('试试这些任务')}</h3>
          {taskExamples.map((example) => (
            <button key={example} onClick={() => void run(t(example))}>
              {t(example)}
              <ArrowRight size={16} />
            </button>
          ))}
        </section>
      ) : results.length ? (
        <div className="match-results">
          <div className="section-heading">
            <h3>
              {t('命中')} {results.length} {t('个工具')}
            </h3>
            <small>
              <ShieldCheck size={15} />
              {t('未执行任何命令')}
            </small>
          </div>
          {results.map((m) => {
            const source = {
              kind: m.url?.startsWith('https://github.com/')
                ? ('github' as const)
                : ('web' as const),
              url: m.url,
              origin: 'paste' as const,
            }
            return (
              <article key={m.id} className="surface match-result">
                <div className="item-head">
                  <ProjectLogo entry={{ ...source, id: m.id, name: m.name }} />
                  <div className="item-title">
                    <h3>{m.name}</h3>
                    <Source e={source} />
                  </div>
                  <button className="secondary" onClick={() => open(m.id)}>
                    {t('查看详情')}
                    <ArrowRight size={14} />
                  </button>
                </div>
                <div className="reasons">
                  {m.reasons.map((reason) => (
                    <span className="tag" key={reason}>
                      {matchReason(reason)}
                    </span>
                  ))}
                </div>
                <p className="body-copy">{m.card.capabilities.map(t).join(' · ')}</p>
                <div className="callout">
                  <ShieldCheck size={17} />
                  <p>{warning(m.warning)}</p>
                </div>
                <details>
                  <summary>
                    <BookOpen size={16} />
                    {t('展开运行手册')}
                    <ChevronDown size={16} />
                  </summary>
                  <RunbookPanel card={m.card} />
                </details>
              </article>
            )
          })}
        </div>
      ) : (
        <div className="empty-panel">
          <ScanSearch size={30} />
          <strong>{t('没有合适的已验真工具')}</strong>
          <span>{t('尝试描述文件格式、目标场景或具体工具名。')}</span>
        </div>
      )}
    </div>
  )
}
const cfgIcons = { codex: Command, claude: Terminal, cursor: CodeXml }
const routing = {
  codex: '~/.codex/AGENTS.md',
  claude: '~/.claude/CLAUDE.md',
  cursor: 'Cursor Settings → Rules → User Rules',
}
export function GuidePage() {
  const [target, setTarget] = useState<Client>('codex')
  const [data, set] = useState<Setup | null>(null)
  const [error, setError] = useState('')
  const [check, refreshStatus] = useState(0)
  const [method, setMethod] = useState<'native' | 'cli' | 'json'>('native')
  useEffect(() => {
    let live = true
    set(null)
    setError('')
    setMethod('native')
    api
      .setup(target)
      .then((d) => {
        if (live) set(d)
      })
      .catch((e) => setError(explain(e)))
    return () => {
      live = false
    }
  }, [target, check])
  return (
    <div className="secondary-page guide">
      <div className="page-heading">
        <div className="page-icon">
          <Layers />
        </div>
        <h1>{t('一键接入向导')}</h1>
        <p>{t('让新对话先查询你的本地工具库。所有路径均已按本机环境生成。')}</p>
      </div>
      <div className="client-picker">
        {clients.map((key) => {
          const Icon = cfgIcons[key]
          return (
            <button aria-pressed={target === key} key={key} onClick={() => setTarget(key)}>
              <Icon size={21} />
              {clientName[key]}
              {target === key && <Check className="client-check" size={16} />}
            </button>
          )
        })}
      </div>
      {target === 'codex' && data?.codexStatus && (
        <section className="vault-connection">
          <div className="connection-title">
            <ShieldCheck size={20} />
            <strong>
              {Object.values(data.codexStatus).every(Boolean)
                ? t('Codex 已配置')
                : t('检查 Codex 配置')}
            </strong>
            <button type="button" onClick={() => refreshStatus((v) => v + 1)}>
              {t('重新检测')}
            </button>
          </div>
          <p>{t('新任务先查询本地工具库。使用收藏工具前，Codex 会先说明用途和风险并等待确认。')}</p>
          <div className="codex-flags">
            {(['mcp', 'rules', 'skill'] as const).map((k) => (
              <span key={k} className={data.codexStatus?.[k] ? 'ready' : ''}>
                {data.codexStatus?.[k] ? <Check size={14} /> : <CircleDot size={14} />}
                {k === 'mcp' ? t('本地 MCP 路径') : k === 'rules' ? t('全局规则') : 'Skill'}
              </span>
            ))}
          </div>
          {data.connectCommand && !Object.values(data.codexStatus).every(Boolean) && (
            <>
              <p>
                {t(
                  '关闭旧会话后，在 PowerShell 运行下方命令。它会先备份，再合并用户级 MCP、全局规则和 Skill。',
                )}
              </p>
              <CodeBox title="PowerShell" content={data.connectCommand} />
            </>
          )}
        </section>
      )}
      {error ? (
        <Message error>{error}</Message>
      ) : !data ? (
        <Busy />
      ) : (
        <div className="guide-steps">
          <section className="surface">
            <span className="step-index">1</span>
            <div>
              <h2>{t('连接本地 MCP 服务')}</h2>
              <p className="body-copy">
                {t('将配置合并到')} <code>{t(data.configPath)}</code>
                {t('，保留已有的其他服务。客户端会按需启动 stdio 子进程，无需保持看板在线。')}
              </p>
              {target !== 'cursor' && (
                <div className="format-tabs">
                  <button
                    className={method === 'native' ? 'selected' : ''}
                    onClick={() => setMethod('native')}
                  >
                    {target === 'codex' ? t('原生 TOML') : t('项目 JSON')}
                  </button>
                  <button
                    className={method === 'cli' ? 'selected' : ''}
                    onClick={() => setMethod('cli')}
                  >
                    {t('全局 CLI 命令')}
                  </button>
                  {target === 'codex' && (
                    <button
                      className={method === 'json' ? 'selected' : ''}
                      onClick={() => setMethod('json')}
                    >
                      {t('通用 MCP JSON')}
                    </button>
                  )}
                </div>
              )}
              {method === 'json' && (
                <p className="hint">
                  {t('适用于接受 mcpServers 的配置界面。Codex 的 config.toml 请使用原生 TOML。')}
                </p>
              )}
              <CodeBox
                title={
                  method === 'cli'
                    ? data.platform
                    : method === 'json'
                      ? 'mcpServers'
                      : t(data.configPath)
                }
                content={
                  method === 'cli' && data.cli
                    ? data.cli
                    : target === 'codex' && method === 'native'
                      ? data.toml
                      : data.json
                }
              />
            </div>
          </section>
          <section className="surface">
            <span className="step-index">2</span>
            <div>
              <h2>{t('安装全局路由 Skill')}</h2>
              <p className="body-copy">
                {t('在')} {data.platform} {t('中执行一次，将路由 Skill 复制到')}{' '}
                <code>{data.skillsPath}</code>
                {t('。命令只安装本项目的路由说明。')}
              </p>
              <CodeBox title={data.platform} content={data.command} />
              <details open>
                <summary>
                  <FileCode2 size={16} />
                  {t('新对话优先查询规则')}
                  <ChevronDown size={16} />
                </summary>
                <p className="body-copy">
                  {t('将下方规则追加到')} <code>{routing[target]}</code>
                  {t('，让新对话明确知道先查什么。是否自动触发取决于客户端的规则加载与工具权限。')}
                </p>
                <CodeBox
                  title="AGENTS_SNIPPET.md"
                  content={englishMode() ? englishRouting : data.instructions}
                />
              </details>
            </div>
          </section>
          <section className="surface">
            <span className="step-index">3</span>
            <div>
              <h2>{t('用新对话验证召回')}</h2>
              <p className="body-copy">
                {t('重新打开客户端，确认 nox_vault 已启用并能列出四个工具。试着发送这条消息。')}
              </p>
              <div className="demo-prompt">
                <p>
                  {t('我想把一批 PDF 转成 Markdown。请先检查我的武器库，只给建议，不运行命令。')}
                </p>
                <Copy
                  text={t(
                    '我想把一批 PDF 转成 Markdown。请先检查我的武器库，只给建议，不运行命令。',
                  )}
                />
              </div>
              <div className="guide-notes">
                <span>
                  <CircleDot />
                  {t('本机 stdio')}
                </span>
                <span>
                  <Monitor />
                  {t('共享 SQLite')}
                </span>
                <span>
                  <CopyCheck />
                  {t('执行前二次确认')}
                </span>
                <span>
                  <Globe />
                  {t('无云端中转')}
                </span>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}

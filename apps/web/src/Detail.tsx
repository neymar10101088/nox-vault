import { t, englishMode } from './i18n'
import { useEffect, useState } from 'react'
import {
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Download,
  FileCode2,
  GitFork,
  Info,
  LoaderCircle,
  RefreshCw,
  ShieldCheck,
  Star,
  Trash2,
  TriangleAlert,
  Upload,
} from 'lucide-react'
import {
  clientName,
  clients,
  riskText,
  statusText,
  type Client,
  type Entry,
  type FinalStatus,
  type WeaponCard,
} from '@armory/shared'
import { api, explain, type Notify } from './api'
import { Gauge, Source, Tags } from './Board'
import { ProjectLogo } from './art'
import { CardEditor } from './CardEditor'
import { Busy, CodeBox, Message, Modal, Select } from './ui'

const date = (s: string) =>
  new Date(s).toLocaleString(englishMode() ? 'en' : 'zh-CN', { hour12: false })
const origins = {
  paste: '快速投喂',
  batch: '批量导入',
  mcp: 'MCP',
  bookmark: 'X 书签',
  screenshot: '截图识别',
  sample: '示例',
}
const judged = {
  supported: '资料支持',
  partial: '部分支持',
  exaggerated: '可能夸大',
  unknown: '无法判断',
}
function EvidencePanel({ e }: { e: Entry }) {
  const v = e.evidence
  const info = [
    [t('来源'), t(origins[e.origin])],
    [t('HTTP 状态'), v.httpStatus === undefined ? t('未取得') : String(v.httpStatus)],
    ...(e.kind === 'github'
      ? [
          [
            t('最近提交'),
            v.ageDays === undefined
              ? t('未知')
              : v.ageDays === 0
                ? t('今天')
                : v.ageDays + t(' 天前'),
          ],
          [
            t('归档状态'),
            v.archived === undefined ? t('未知') : v.archived ? t('已归档') : t('未归档'),
          ],
          [t('开源协议'), v.license || t('未知')],
          [t('依赖复杂度'), v.complexity || t('未知')],
        ]
      : e.kind === 'web'
        ? [
            [t('付费情况'), v.pricing || t('未确认')],
            [t('信用卡'), v.creditCard || t('未确认')],
          ]
        : []),
  ]
  return (
    <div className="panel-stack">
      <section>
        <div className="section-heading">
          <h3>{t('验真证据')}</h3>
          <small>
            {v.engine === 'llm'
              ? v.model?.via === 'codex'
                ? t('Codex CLI + 规则')
                : t('模型 + 规则')
              : v.engine === 'demo'
                ? t('静态示例')
                : v.engine === 'waiting'
                  ? t('等待处理')
                  : t('本地规则')}
          </small>
        </div>
        <div className="detail-grid">
          {info.map(([label, value]) => (
            <div
              key={label}
              title={label === t('最近提交') && v.lastCommit ? date(v.lastCommit) : undefined}
            >
              <small>{label}</small>
              <strong>
                {label === t('依赖复杂度') && englishMode()
                  ? ({ 高: 'High', 中: 'Medium', 低: 'Low' } as Record<string, string>)[
                      value || ''
                    ] || value
                  : t(value)}
              </strong>
            </div>
          ))}
          {v.stars !== undefined && (
            <div>
              <small>
                <Star size={13} />
                Star
              </small>
              <strong>{v.stars.toLocaleString()}</strong>
            </div>
          )}
          {v.forks !== undefined && (
            <div>
              <small>
                <GitFork size={13} />
                Fork
              </small>
              <strong>{v.forks.toLocaleString()}</strong>
            </div>
          )}
        </div>
        {v.commercial && (
          <p className="info-line">
            <ShieldCheck size={16} />
            {t(v.commercial)}
          </p>
        )}
        {v.dependencies?.length ? (
          <p className="info-line">
            <FileCode2 size={16} />
            {v.dependencies.map(t).join(' · ')}
          </p>
        ) : null}
        {v.priceEvidence && <blockquote>{v.priceEvidence}</blockquote>}
        {v.checkedAt && (
          <p className="info-line">
            <Clock3 size={15} />
            {e.sample ? t('示例时间') : t('检查于')} {date(v.checkedAt)}
          </p>
        )}
        {v.target && v.target !== e.url && (
          <a className="text-link" href={v.target} target="_blank" rel="noreferrer">
            {t('查看最终网址')} <ArrowUpRight size={13} />
          </a>
        )}
      </section>
      {v.model && (
        <section>
          <h3>{t('原帖与资料对照')}</h3>
          <p className="body-copy">
            {t(judged[v.model.support])} {t('· 模型评分')} {v.model.score} / 100
          </p>
          <blockquote>{v.model.critique}</blockquote>
        </section>
      )}
      {(v.signals.length > 0 || v.notes.length > 0) && (
        <section>
          <h3>{t('风险与备注')}</h3>
          {v.signals.map((s, i) => (
            <p className="info-line" key={i}>
              <TriangleAlert size={15} className="ink-reference" />
              {t(s)}
            </p>
          ))}
          {v.notes.map((s, i) => (
            <p className="info-line" key={i}>
              <Info size={15} />
              {t(s)}
            </p>
          ))}
        </section>
      )}
      {(v.excerpt || v.readme) && (
        <section>
          <h3>{e.kind === 'github' ? t('README 摘要') : t('页面摘要')}</h3>
          <p className="body-copy">
            {(e.sample ? t(v.excerpt) : v.excerpt)?.slice(0, 950)}
            {(v.excerpt?.length || 0) > 950 ? '…' : ''}
          </p>
          {v.readme && (
            <details className="raw">
              <summary>
                <BookOpen size={15} />
                {t('查看 README 原文')}
                <ChevronRight size={15} />
              </summary>
              <pre>{v.readme}</pre>
            </details>
          )}
        </section>
      )}
      <section>
        <h3>{t('投喂原文')}</h3>
        <p className="body-copy original">{e.sample ? t(e.sourceText) : e.sourceText}</p>
      </section>
    </div>
  )
}
export function RunbookPanel({ card }: { card: WeaponCard }) {
  return (
    <div className="panel-stack runbook">
      <section>
        <div className="section-heading">
          <h3>{t('触发场景')}</h3>
          <span className="risk">{t(riskText[card.risk_level])}</span>
        </div>
        <ul>
          {card.trigger_scenarios.map((s, i) => (
            <li key={i}>{t(s)}</li>
          ))}
        </ul>
      </section>
      <section>
        <h3>{t('核心能力')}</h3>
        <ul>
          {card.capabilities.map((s, i) => (
            <li key={i}>{t(s)}</li>
          ))}
        </ul>
        <div className="io-row">
          <b>{t('输入')}</b>
          <span>{t(card.input)}</span>
        </div>
        <div className="io-row">
          <b>{t('输出')}</b>
          <span>{t(card.output)}</span>
        </div>
      </section>
      <section>
        <h3>{t('安装与运行')}</h3>
        <p className="hint">
          {t('命令来自第三方资料，请先核对来源和权限。用户明确确认前，Agent 只能读取手册。')}
        </p>
        {card.install_cmd ? (
          <CodeBox title={t('安装示例')} content={card.install_cmd} />
        ) : (
          <p className="info-line">{t('无可核实的安装命令')}</p>
        )}
        {card.run_cmd ? (
          <CodeBox title={t('运行示例')} content={card.run_cmd} />
        ) : (
          <p className="info-line">{t('未提取到运行命令，请查阅原文档。')}</p>
        )}
        <ol>
          {card.steps.map((step, i) => (
            <li key={i}>{t(step)}</li>
          ))}
        </ol>
      </section>
      <section>
        <h3>{t('注意事项')}</h3>
        <ul>
          {card.precautions.map((s, i) => (
            <li key={i}>{t(s)}</li>
          ))}
        </ul>
      </section>
    </div>
  )
}
interface Props {
  id: string
  version: number
  close: () => void
  refresh: () => void
  notify: Notify
}
export function Detail({ id, version, close, refresh, notify }: Props) {
  const [e, set] = useState<Entry | null>(null)
  const [tab, setTab] = useState<'evidence' | 'card'>('evidence')
  const [target, setTarget] = useState<Client>('codex')
  const [syncMsg, setSync] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState(false)
  const [link, setLink] = useState('')
  const [confirm, setConfirm] = useState(false)
  useEffect(() => {
    let live = true
    api
      .entry(id)
      .then((v) => {
        if (live) set(v)
      })
      .catch((err) => {
        if (live) setError(explain(err))
      })
    return () => {
      live = false
    }
  }, [id, version])
  const action = async (fn: () => Promise<void>) => {
    setBusy(true)
    setError('')
    setSync('')
    try {
      await fn()
    } catch (err) {
      setError(explain(err))
    } finally {
      setBusy(false)
    }
  }
  function update(value: string) {
    if (!e) return
    void action(async () => {
      const row = await api.change(e, value as FinalStatus | 'recheck')
      set(row)
      setTab('evidence')
      setEditing(false)
      setConfirm(false)
      refresh()
    })
  }
  return (
    <Modal title={t('项目详情')} close={close} variant="drawer">
      <div className="modal-body drawer-body">
        {e ? (
          <div className="detail-content">
            <div className="item-head">
              <ProjectLogo entry={e} />
              <div className="item-title">
                <h2>{e.name}</h2>
                {e.url ? (
                  <a className="source-link" href={e.url} target="_blank" rel="noreferrer">
                    <Source e={e} />
                    <ArrowUpRight size={14} />
                  </a>
                ) : (
                  <Source e={e} />
                )}
              </div>
              <Gauge score={e.score} />
            </div>
            <div className="detail-chips">
              <span className={'badge ink-' + e.status}>{t(statusText[e.status])}</span>
              {e.manual && <span className="tag">{t('手动指定')}</span>}
              {e.sample && <span className="tag">{t('示例数据')}</span>}
              {e.edited && <span className="tag">{t('手册已编辑')}</span>}
              <Tags tags={e.tags} />
            </div>
            <p className="body-copy">{e.sample ? t(e.summary) : e.summary}</p>
            <div className={'verdict ' + e.status}>
              {e.status === 'verified' ? <CheckCircle2 size={17} /> : <Info size={17} />}
              <p>
                {e.worker === 'checking'
                  ? t('正在读取来源，结果会自动更新…')
                  : e.sample
                    ? t(e.comment)
                    : e.comment}
              </p>
            </div>
            {(!e.url || e.kind === 'x') && e.status !== 'pending' && (
              <form
                className="attach-link"
                onSubmit={(ev) => {
                  ev.preventDefault()
                  void action(async () => {
                    set(await api.attach(e, link))
                    setLink('')
                    setTab('evidence')
                    refresh()
                  })
                }}
              >
                <input
                  className="field"
                  aria-label={t('项目链接')}
                  placeholder={t('补充官网或 GitHub 地址')}
                  value={link}
                  onChange={(ev) => setLink(ev.target.value)}
                />
                <button type="submit" className="secondary" disabled={busy || !link.trim()}>
                  {t('补充链接并验真')}
                </button>
              </form>
            )}
            <div className="state-controls">
              <Select
                label={t('手动覆写状态')}
                value={e.status}
                set={update}
                disabled={busy}
                options={[
                  ...(e.status === 'pending' ? [{ value: 'pending', label: t('待验真') }] : []),
                  ...(['verified', 'reference', 'rejected'] as const).map((s) => ({
                    value: s,
                    label: t('设为') + t(statusText[s]),
                  })),
                ]}
              />
              <button
                className="secondary"
                disabled={busy || e.worker === 'checking' || e.worker === 'waiting'}
                onClick={() => update('recheck')}
              >
                <RefreshCw size={15} className={e.worker === 'checking' ? 'animate-spin' : ''} />
                {t('重新验真')}
              </button>
            </div>
            <div className="tabs">
              <button
                className={tab === 'evidence' || !e.card ? 'selected' : ''}
                onClick={() => setTab('evidence')}
              >
                {t('验真详情')}
              </button>
              <button
                className={tab === 'card' && e.card ? 'selected' : ''}
                disabled={!e.card}
                title={!e.card ? t('仅已入库工具生成武器卡') : ''}
                onClick={() => setTab('card')}
              >
                {t('武器卡 & Skill')}
              </button>
            </div>
            {tab === 'evidence' || !e.card ? (
              <EvidencePanel e={e} />
            ) : editing ? (
              <CardEditor
                entry={e}
                busy={busy}
                cancel={() => setEditing(false)}
                commit={(fn) =>
                  void action(async () => {
                    set(await fn())
                    setEditing(false)
                    refresh()
                  })
                }
              />
            ) : (
              <>
                <div className="edit-row">
                  <button className="secondary" onClick={() => setEditing(true)}>
                    {t('编辑武器卡')}
                  </button>
                </div>
                <RunbookPanel card={e.card} />
                <section className="sync-block">
                  <h3>{t('导出标准 Skill')}</h3>
                  <p className="hint">
                    {t(
                      '同步会写入所选客户端的个人 skills 目录。副本使用前会要求重新核对本地状态。',
                    )}
                  </p>
                  <div className="state-controls">
                    <Select<Client>
                      label={t('同步客户端')}
                      value={target}
                      set={setTarget}
                      options={clients.map((c) => ({ value: c, label: clientName[c] }))}
                    />
                    <button
                      className="secondary"
                      disabled={busy}
                      onClick={() =>
                        void action(async () => {
                          setSync(t('已写入 ') + (await api.sync(e, target)).file)
                        })
                      }
                    >
                      <Upload size={15} />
                      {t('同步 Skill')}
                    </button>
                  </div>
                  {syncMsg && <Message>{syncMsg}</Message>}
                </section>
              </>
            )}
          </div>
        ) : (
          !error && <Busy />
        )}
      </div>
      {error && (
        <div className="drawer-error">
          <Message error>{error}</Message>
        </div>
      )}
      {e && (
        <div className="modal-actions drawer-actions">
          {confirm ? (
            <>
              <span>{t('确认删除此条目？')}</span>
              <button onClick={() => setConfirm(false)} className="secondary">
                {t('取消')}
              </button>
              <button
                onClick={() =>
                  void action(async () => {
                    await api.delete(e)
                    close()
                    refresh()
                    notify(t('已删除本地条目'))
                  })
                }
                className="danger"
                disabled={busy}
              >
                {t('确认删除')}
              </button>
            </>
          ) : (
            <>
              <button
                title={t('删除条目')}
                aria-label={t('删除条目')}
                className="icon-btn"
                onClick={() => setConfirm(true)}
              >
                <Trash2 size={17} />
              </button>
              {e.card && (
                <a className="primary" href={'/api/entries/' + e.id + '/skill'} download="SKILL.md">
                  <Download size={16} />
                  {t('导出 SKILL.md')}
                </a>
              )}
              {!e.card && (
                <button className="secondary" onClick={close}>
                  {t('关闭')}
                </button>
              )}
              {busy && <LoaderCircle size={14} className="animate-spin" />}
            </>
          )}
        </div>
      )}
    </Modal>
  )
}

import { t } from './i18n'
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import {
  AlertCircle,
  ArrowDownWideNarrow,
  Bookmark,
  Check,
  ChevronDown,
  CircleCheck,
  CircleDashed,
  CircleX,
  Clock3,
  Columns3,
  Ellipsis,
  ExternalLink,
  FileSearch,
  Filter,
  Info,
  List,
  LoaderCircle,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  Tag,
  TriangleAlert,
  X,
} from 'lucide-react'
import { statuses, statusText, type FinalStatus, type Preview, type Status } from '@armory/shared'
import { Dropdown } from './ui'
import { GitHub, ProjectLogo } from './art'
import { api, explain, type BoardData, type Notify } from './api'

const stateIcons = {
  pending: CircleDashed,
  verified: CircleCheck,
  reference: Bookmark,
  rejected: CircleX,
}
const sorts = ['最近添加', '评分优先', '名称排序'] as const
type Sort = (typeof sorts)[number]
export const stars = (count: number) =>
  count >= 1000000
    ? (count / 1000000).toFixed(1) + 'M'
    : count >= 1000
      ? (count / 1000).toFixed(1).replace(/\.0$/, '') + 'k'
      : String(count)
export function Source({ e }: { e: Pick<Preview, 'url' | 'kind' | 'origin'> }) {
  const url = e.url ? new URL(e.url) : null
  const text = url
    ? e.kind === 'github'
      ? url.pathname.slice(1)
      : url.hostname.replace(/^www\./, '')
    : e.origin === 'screenshot'
      ? t('截图识别')
      : t('文字收藏')
  return (
    <span className="item-source" title={text}>
      {e.kind === 'github' && <GitHub size={13} />}
      <span>{text}</span>
    </span>
  )
}
export function Gauge({ score }: { score: number | null }) {
  if (score === null) return null
  return (
    <span
      className={'gauge ' + (score >= 70 ? 'high' : score >= 30 ? 'medium' : 'low')}
      title={t('可用性评分 ') + score + ' / 100'}
      role="img"
      aria-label={t('可用性评分 ') + score + t(' 分')}
    >
      <svg viewBox="0 0 38 38">
        <circle className="gauge-bg" cx="19" cy="19" r="16" />
        <circle
          cx="19"
          cy="19"
          r="16"
          strokeDasharray={score + ' ' + (100 - score)}
          strokeLinecap="round"
          pathLength="100"
        />
      </svg>
      <b>{score}</b>
    </span>
  )
}
export function Tags({ tags, filter }: { tags: string[]; filter?: (s: string) => void }) {
  return (
    <div className="tag-row">
      {tags.map((tag) =>
        filter ? (
          <button
            key={t(tag)}
            className="tag"
            title={t('按 ') + t(tag) + t(' 筛选')}
            onClick={() => filter(tag)}
          >
            {t(tag)}
          </button>
        ) : (
          <span key={t(tag)} className="tag">
            {t(tag)}
          </span>
        ),
      )}
    </div>
  )
}
type Update = (e: Preview, next: FinalStatus | 'recheck') => Promise<void>
interface ItemProps {
  e: Preview
  open: (id: string) => void
  update: Update
  filter: (s: string) => void
}
function Actions({ e, open, update }: Omit<ItemProps, 'filter'>) {
  return (
    <Dropdown
      label={e.name + t(' 更多操作')}
      button={<Ellipsis size={18} />}
      buttonClass="icon-btn more"
    >
      {(close) => (
        <>
          <button
            onClick={() => {
              close()
              open(e.id)
            }}
          >
            <FileSearch />
            {t('查看详情')}
          </button>
          <button
            disabled={e.worker === 'checking'}
            onClick={() => {
              close()
              void update(e, 'recheck')
            }}
          >
            <RefreshCw />
            {t('重新验真')}
          </button>
          {e.url && (
            <a href={e.url} target="_blank" rel="noreferrer" onClick={close}>
              <ExternalLink />
              {t('打开来源')}
            </a>
          )}
          <div className="menu-hint">{t('手动移至')}</div>
          {(['verified', 'reference', 'rejected'] as const)
            .filter((s) => e.status !== s)
            .map((s) => {
              const Icon = stateIcons[s]
              return (
                <button
                  key={t(s)}
                  onClick={() => {
                    close()
                    void update(e, s)
                  }}
                >
                  <Icon className={'ink-' + s} />
                  {t(statusText[s])}
                </button>
              )
            })}
        </>
      )}
    </Dropdown>
  )
}
function ToolCard({ e, open, update, filter }: ItemProps) {
  const checking = e.worker === 'checking'
  return (
    <article className={'tool-card ' + e.status}>
      <button
        className="card-open"
        onClick={() => open(e.id)}
        aria-label={t('查看 ') + e.name + t(' 详情')}
      />
      <div className="item-head">
        <ProjectLogo entry={e} />
        <div className="item-title">
          <h3 title={e.name}>{e.name}</h3>
          <Source e={e} />
        </div>
        <Gauge score={e.score} />
      </div>
      <p className="item-desc">{e.sample ? t(e.summary) : e.summary}</p>
      {e.tags.length > 0 && <Tags filter={filter} tags={e.tags.slice(0, 3)} />}
      <div className="card-bottom">
        {e.status === 'pending' ? (
          <>
            {e.worker === 'demo' ? (
              <>
                <span className="await">
                  <Clock3 size={14} />
                  {t('等待验真')}
                </span>
                <button className="mini-action" onClick={() => void update(e, 'recheck')}>
                  {t('开始验真')}
                </button>
              </>
            ) : (
              <span className="await">
                {checking ? (
                  <LoaderCircle size={14} className="animate-spin" />
                ) : (
                  <Clock3 size={14} />
                )}
                {checking ? t('正在核对来源…') : t('已加入队列')}
              </span>
            )}
          </>
        ) : e.status === 'verified' ? (
          <>
            {e.stars !== undefined && (
              <span className="card-star">
                <Star size={14} />
                {stars(e.stars)}
              </span>
            )}
            {e.stars !== undefined && <span className="meta-dot" />}
            <span className="skill-ready">
              <ShieldCheck size={15} />
              {t('Skill 已生成')}
            </span>
          </>
        ) : (
          <span className="card-warning" title={e.sample ? t(e.comment) : e.comment}>
            {e.status === 'reference' ? <TriangleAlert size={14} /> : <AlertCircle size={14} />}
            <span>
              {e.sample ? t(e.comment.split(/[，。；]/)[0]) : e.comment.split(/[，。；]/)[0]}
            </span>
          </span>
        )}
        <Actions e={e} open={open} update={update} />
      </div>
    </article>
  )
}

interface Props {
  data: BoardData
  open: (id: string) => void
  notify: Notify
  refresh: () => void
  add: () => void
  q: string
  setQ: (q: string) => void
  search: RefObject<HTMLInputElement | null>
  filter: string
  setFilter: (q: string) => void
}
export function Board({
  data,
  open,
  notify,
  refresh,
  add,
  q,
  setQ,
  search,
  filter,
  setFilter,
}: Props) {
  const [layout, setLayout] = useState(
    localStorage.getItem('armory-layout') === 'list' ? 'list' : 'columns',
  )
  const [sort, setSort] = useState<Sort>(sorts[0])
  const [catalog, setCatalog] = useState<Preview[]>(data.items)
  const [pending, setPending] = useState('')
  const tabs = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!q) setCatalog(data.items)
  }, [data.items, q])
  const tags = useMemo(
    () =>
      [...new Set([...catalog, ...data.items].flatMap((e) => e.tags))].sort((a, b) =>
        a.localeCompare(b, 'zh-CN'),
      ),
    [catalog, data.items],
  )
  const items = data.items
    .filter((i) => !filter || i.tags.includes(filter))
    .sort((a, b) =>
      sort === '评分优先'
        ? (b.score ?? -1) - (a.score ?? -1)
        : sort === '名称排序'
          ? a.name.localeCompare(b.name, 'zh-CN')
          : b.createdAt.localeCompare(a.createdAt),
    )
  const update: Update = async (e, next) => {
    if (pending) return
    setPending(e.id)
    try {
      await api.change(e, next)
      refresh()
      notify(
        next === 'recheck'
          ? t('已加入验真队列')
          : e.name +
              t(' 已移至「') +
              t(statusText[next]) +
              (document.documentElement.lang === 'en' ? '”' : '」'),
      )
    } catch (error) {
      notify(explain(error), true)
      refresh()
    } finally {
      setPending('')
    }
  }
  const setView = (v: string) => {
    setLayout(v)
    localStorage.setItem('armory-layout', v)
  }
  function clear() {
    setFilter('')
    setQ('')
  }
  function empty(s: Status) {
    return (
      <div className="column-empty">
        {s === 'pending' && !q && !filter ? (
          <button onClick={add}>
            <Plus size={16} />
            {t('投喂新项目')}
          </button>
        ) : (
          <span>{q || filter ? t('暂无匹配') : t('暂无项目')}</span>
        )}
      </div>
    )
  }
  return (
    <section aria-label={t('武器看板')} className="board">
      <div className="board-tools">
        <div className="board-title">
          <h2>{t('武器看板')}</h2>
          <span className="count-total">{items.length}</span>
          {items.some((i) => i.sample) && (
            <Dropdown
              align="left"
              label={t('关于示例数据')}
              button={
                <>
                  <Info size={13} />
                  {t('示例数据')}
                </>
              }
              buttonClass="sample-btn"
            >
              {() => (
                <p className="note-pop">
                  {t(
                    '内置 5 条本地静态示例，分数与星标用于演示。点击项目可重新验真，或在设置里清空示例。',
                  )}
                </p>
              )}
            </Dropdown>
          )}
        </div>
        <div className="board-controls">
          <div className="search-wrap">
            <Search size={16} />
            <input
              ref={search}
              type="text"
              placeholder={t('搜索武器…')}
              aria-label={t('搜索武器')}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setQ('')
                  search.current?.blur()
                }
              }}
            />
            {q ? (
              <button aria-label={t('清空搜索')} className="icon-btn" onClick={() => setQ('')}>
                <X size={14} />
              </button>
            ) : (
              <kbd>Ctrl K</kbd>
            )}
          </div>
          <Dropdown
            label={t('按场景筛选')}
            active={!!filter}
            buttonClass="secondary filter-btn"
            button={
              <>
                <SlidersHorizontal size={15} />
                <span>{t(filter) || t('全部场景')}</span>
                <ChevronDown size={14} />
              </>
            }
          >
            {(close) => (
              <>
                <button
                  onClick={() => {
                    setFilter('')
                    close()
                  }}
                >
                  <Filter />
                  {t('全部场景')}
                  {!filter && <Check className="chosen" />}
                </button>
                {tags.map((tag) => (
                  <button
                    key={tag}
                    onClick={() => {
                      setFilter(tag)
                      close()
                    }}
                  >
                    <Tag />
                    {t(tag)}
                    {filter === tag && <Check className="chosen" />}
                  </button>
                ))}
              </>
            )}
          </Dropdown>
          <Dropdown
            label={t('排序方式')}
            buttonClass="secondary sort-btn"
            button={<ArrowDownWideNarrow size={17} />}
          >
            {(close) =>
              sorts.map((s) => (
                <button
                  key={t(s)}
                  onClick={() => {
                    setSort(s)
                    close()
                  }}
                >
                  {t(s)}
                  {s === sort && <Check className="chosen" />}
                </button>
              ))
            }
          </Dropdown>
          <div className="view-switch" ref={tabs}>
            <button
              aria-label={t('看板视图')}
              title={t('看板视图')}
              aria-pressed={layout === 'columns'}
              onClick={() => setView('columns')}
            >
              <Columns3 size={16} />
            </button>
            <button
              aria-label={t('列表视图')}
              title={t('列表视图')}
              aria-pressed={layout === 'list'}
              onClick={() => setView('list')}
            >
              <List size={17} />
            </button>
          </div>
        </div>
      </div>
      {(q || filter) && (
        <div className="active-filter">
          {t('匹配')} {items.length} {t('个项目')}{' '}
          {filter && <span className="tag">{t(filter)}</span>}
          <button onClick={clear}>
            {t('清除筛选')}
            <X size={13} />
          </button>
        </div>
      )}
      {!items.length && (q || filter) ? (
        <div className="empty-panel">
          <Search size={28} />
          <strong>{t('没有找到匹配的工具')}</strong>
          <button className="secondary" onClick={clear}>
            {t('查看全部')}
          </button>
        </div>
      ) : layout === 'columns' ? (
        <div className="board-grid">
          {statuses.map((s) => {
            const rows = items.filter((e) => e.status === s)
            const Icon = stateIcons[s]
            return (
              <section className={'lane ' + s} key={s} aria-label={t(statusText[s])}>
                <div className="lane-title">
                  <span className={'state-symbol ink-' + s}>
                    <Icon size={18} strokeWidth={2.2} />
                  </span>
                  <h3>{t(statusText[s])}</h3>
                  <span className="lane-count">{rows.length}</span>
                  {s === 'pending' && (
                    <button
                      onClick={add}
                      className="icon-btn"
                      aria-label={t('聚焦投喂栏')}
                      title={t('投喂新项目')}
                    >
                      <Plus size={17} />
                    </button>
                  )}
                </div>
                {rows.length
                  ? rows.map((e) => (
                      <ToolCard key={e.id} e={e} open={open} update={update} filter={setFilter} />
                    ))
                  : empty(s)}
              </section>
            )
          })}
        </div>
      ) : (
        <div className="list-panel">
          {items.length
            ? items.map((e) => {
                const Icon = stateIcons[e.status]
                return (
                  <div className="list-line" key={e.id}>
                    <button className="list-open" onClick={() => open(e.id)}>
                      <ProjectLogo entry={e} />
                      <span>
                        <strong>{e.name}</strong>
                        <Source e={e} />
                      </span>
                    </button>
                    <span className={'list-state ink-' + e.status}>
                      <Icon size={15} />
                      {t(statusText[e.status])}
                    </span>
                    <Tags tags={e.tags.slice(0, 2)} filter={setFilter} />
                    <Gauge score={e.score} />
                    <Actions e={e} open={open} update={update} />
                  </div>
                )
              })
            : empty('pending')}
        </div>
      )}
    </section>
  )
}

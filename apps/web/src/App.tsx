import { t } from './i18n'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  CloudOff,
  LayoutGrid,
  Languages,
  LoaderCircle,
  Moon,
  PlugZap,
  ScanSearch,
  Settings as Gear,
  Sun,
  X,
} from 'lucide-react'
import type { PublicSettings } from '@armory/shared'
import { api, explain, type BoardData, type Notify } from './api'
import { Brand } from './art'
import { VaultFooter } from './About'
import { useLanguage, switchLanguage } from './i18n'
import { Board } from './Board'
import { Capture } from './Capture'
import { Detail } from './Detail'
import { Settings } from './Settings'
import { GuidePage, RecallPage } from './ExtraPages'
import { DesktopPreferences } from './desktop/Preferences'
import { Nox } from './desktop/Nox'
import { useDesktop } from './desktop/useDesktop'

const screens = [
  { id: 'board', title: '武器库', icon: LayoutGrid },
  { id: 'recall', title: '任务召回', icon: ScanSearch },
  { id: 'setup', title: '接入向导', icon: PlugZap },
] as const
type Page = (typeof screens)[number]['id']
const pageFromHash = () => screens.find((s) => '#' + s.id === location.hash)?.id || 'board'
export function App() {
  const lang = useLanguage()
  const [page, setPage] = useState<Page>(pageFromHash)
  const [dark, setDark] = useState(document.documentElement.dataset.theme === 'dark')
  const [data, setData] = useState<BoardData>({ items: [], version: -1, queued: 0 })
  const [settings, setSettings] = useState<PublicSettings | null>(null)
  const [editing, setEditing] = useState<'general' | 'vision' | 'about' | null>(null)
  const [desktopSettings, showDesk] = useState(false)
  const desktop = useDesktop((event) => {
    if (event.type !== 'open') return
    if (event.target === 'desktop') {
      showDesk(true)
      return
    }
    showDesk(false)
    if (event.target === 'vision') {
      setEditing('vision')
      return
    }
    location.hash = event.target
  })
  const [broken, setBroken] = useState(false)
  const [id, open] = useState('')
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState('')
  const [toast, setToast] = useState<{ message: string; error: boolean } | null>(null)
  const search = useRef<HTMLInputElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const fetchNo = useRef(0)
  const notify: Notify = useCallback((message, error = false) => setToast({ message, error }), [])
  const refresh = useCallback(() => {
    const seq = ++fetchNo.current
    api
      .board(q.trim())
      .then((value) => {
        if (seq === fetchNo.current) {
          setData(value)
          setBroken(false)
        }
      })
      .catch(() => {
        if (seq === fetchNo.current) setBroken(true)
      })
  }, [q])
  useEffect(() => {
    const timer = setTimeout(refresh, q ? 150 : 0)
    return () => clearTimeout(timer)
  }, [refresh])
  useEffect(() => {
    const load = () =>
      api
        .settings()
        .then(setSettings)
        .catch((e) => notify(explain(e), true))
    void load()
    const change = () => {
      setPage(pageFromHash())
      window.scrollTo({ top: 0 })
      open('')
    }
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [notify])
  useEffect(() => {
    let live = true
    async function tick() {
      if (document.hidden) return
      try {
        const version = await api.version()
        if (live && (version.version !== data.version || broken)) refresh()
      } catch {
        if (live) setBroken(true)
      }
    }
    const timer = setInterval(tick, data.queued ? 900 : 3800)
    document.addEventListener('visibilitychange', tick)
    return () => {
      live = false
      clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [data.version, data.queued, broken, refresh])
  useEffect(() => {
    const keyboard = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (page !== 'board') location.hash = 'board'
        setTimeout(() => {
          search.current?.focus()
          search.current?.select()
        }, 50)
      }
      if (
        page === 'board' &&
        e.key === '/' &&
        !e.ctrlKey &&
        !e.altKey &&
        !(e.target as HTMLElement).closest?.('textarea,input,select')
      ) {
        e.preventDefault()
        search.current?.focus()
      }
    }
    window.addEventListener('keydown', keyboard)
    return () => window.removeEventListener('keydown', keyboard)
  }, [page])
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), toast.error ? 6000 : 3600)
      return () => clearTimeout(timer)
    }
  }, [toast])
  function theme() {
    const next = dark ? 'light' : 'dark'
    document.documentElement.dataset.theme = next
    localStorage.setItem('armory-theme', next)
    setDark(!dark)
  }
  const offline = settings?.offline
  function ingested(item?: string) {
    setQ('')
    setFilter('')
    if (!q) refresh()
    if (item) open(item)
  }
  return (
    <>
      <header className="topbar">
        <div className="shell nav-shell">
          <a href="#board" className="wordmark" aria-label={t('Nox Vault 首页')}>
            <Brand />
            <span>
              Nox <strong>Vault</strong>
            </span>
          </a>
          <nav aria-label={t('主导航')}>
            {screens.map(({ id: key, title, icon: Icon }) => (
              <a key={key} href={'#' + key} aria-current={page === key ? 'page' : undefined}>
                <Icon size={17} />
                {t(title)}
              </a>
            ))}
          </nav>
          <div className="top-actions">
            <div
              className={'connection ' + (broken ? 'disconnected' : offline ? 'offline' : '')}
              title={broken ? t('无法连接本地服务') : t('所有数据保存在本机 SQLite')}
            >
              {broken ? (
                <AlertCircle size={14} />
              ) : offline ? (
                <CloudOff size={15} />
              ) : data.queued ? (
                <LoaderCircle size={14} className="animate-spin" />
              ) : (
                <i />
              )}
              {broken
                ? t('服务离线')
                : offline
                  ? t('离线模式')
                  : data.queued
                    ? data.queued + t(' 项验真中')
                    : t('本地运行')}
            </div>
            <span className="v-line" />
            <button
              className="lang-btn"
              type="button"
              onClick={switchLanguage}
              aria-label={lang === 'zh' ? 'Switch to English' : '切换至中文'}
              title={lang === 'zh' ? 'English' : '中文'}
            >
              <Languages size={16} />
              {lang === 'zh' ? 'EN' : '中文'}
            </button>
            {desktop && (
              <button
                className="kai-board-open"
                title={t('桌面与快捷键')}
                aria-label={t('桌面与快捷键')}
                onClick={() => showDesk(true)}
              >
                <span>
                  <Nox motion={false} />
                </span>
                Nox
              </button>
            )}
            <button
              type="button"
              className="icon-btn"
              onClick={theme}
              aria-label={dark ? t('切换浅色模式') : t('切换深色模式')}
              title={dark ? t('切换浅色模式') : t('切换深色模式')}
            >
              {dark ? <Sun size={19} /> : <Moon size={19} />}
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setEditing('general')}
              aria-label={t('设置')}
              title={t('设置')}
            >
              <Gear size={19} />
            </button>
          </div>
        </div>
      </header>
      <main className="shell">
        {broken && (
          <div className="service-error" role="alert">
            {t('本地服务已断开，正在尝试恢复连接。')}
            <button onClick={refresh}>{t('重试')}</button>
          </div>
        )}
        {page === 'board' ? (
          <>
            <Capture
              input={input}
              done={ingested}
              notify={notify}
              settings={settings}
              openSettings={() => setEditing('vision')}
              blocked={!!editing || !!id || desktopSettings}
            />
            {data.version === -1 ? (
              <div className="empty-panel">
                <LoaderCircle className="animate-spin" size={20} />
                {t('读取本地武器库…')}
              </div>
            ) : (
              <Board
                data={data}
                open={open}
                notify={notify}
                refresh={refresh}
                add={() => input.current?.focus()}
                q={q}
                setQ={setQ}
                search={search}
                filter={filter}
                setFilter={setFilter}
              />
            )}
          </>
        ) : page === 'recall' ? (
          <RecallPage open={open} />
        ) : (
          <GuidePage />
        )}
      </main>
      <VaultFooter open={() => setEditing('about')} />
      {id && (
        <Detail
          key={id}
          id={id}
          refresh={refresh}
          version={data.version}
          close={() => open('')}
          notify={notify}
        />
      )}
      {editing && (
        <Settings
          initial={settings}
          page={editing}
          close={() => setEditing(null)}
          saved={setSettings}
          notify={notify}
          refresh={refresh}
        />
      )}
      {desktopSettings && <DesktopPreferences state={desktop} close={() => showDesk(false)} />}
      {toast && (
        <div
          className={'toast ' + (toast.error ? 'fail' : '')}
          role={toast.error ? 'alert' : 'status'}
        >
          {toast.error ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
          <span>{toast.message}</span>
          <button onClick={() => setToast(null)} aria-label={t('关闭通知')}>
            <X size={15} />
          </button>
        </div>
      )}
    </>
  )
}

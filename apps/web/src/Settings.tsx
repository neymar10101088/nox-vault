import { t } from './i18n'
import { useEffect, useState } from 'react'
import {
  CloudOff,
  CircleCheck,
  Database,
  Eye,
  EyeOff,
  Image,
  Info,
  KeyRound,
  LockKeyhole,
  Plug,
  RefreshCw,
  Settings2,
  TextSearch,
  Terminal,
  Trash2,
  X,
} from 'lucide-react'
import {
  presets,
  type CodexStatus,
  type ModelConfig,
  type Preferences,
  type PublicSettings,
  type SecretChanges,
  type SecretKey,
} from '@armory/shared'
import { api, explain, type Notify } from './api'
import { Busy, Message, Modal, Select } from './ui'
import { GitHub } from './art'
import { About } from './About'

const channels = [
  { key: 'general', label: '本地与隐私', Icon: Settings2 },
  { key: 'text', label: '文本验真', Icon: TextSearch },
  { key: 'vision', label: '截图识别', Icon: Image },
  { key: 'about', label: '关于', Icon: Info },
] as const
type Page = (typeof channels)[number]['key']
const cliStates: Record<CodexStatus['state'], string> = {
  ready: '已登录 ChatGPT',
  missing: '未找到 Codex CLI，请先安装官方命令行工具。',
  'signed-out': '请先在终端运行 codex login 并使用 ChatGPT 登录。',
  'api-key': 'Codex CLI 当前使用 API Key，请切换为 ChatGPT 登录。',
  unsupported: '请更新 Codex CLI，当前版本缺少安全运行选项。',
  failed: '无法检测 Codex CLI，请检查安装和登录状态。',
}
function CliPanel({ vision, offline }: { vision: boolean; offline: boolean }) {
  const [status, show] = useState<CodexStatus>()
  const [attempt, retry] = useState(0)
  useEffect(() => {
    let active = true
    show(undefined)
    void api.codexStatus().then(
      (info) => {
        if (active) show(info)
      },
      () => {
        if (active) show({ state: 'failed' })
      },
    )
    return () => {
      active = false
    }
  }, [attempt])
  return (
    <>
      <section className="cli-panel">
        <div className="cli-heading">
          <span className="cli-emblem">
            <Terminal size={20} />
          </span>
          <div>
            <h3>Codex CLI {status?.version && <code>v{status.version}</code>}</h3>
            <p role="status" data-state={status?.state}>
              {status?.state === 'ready' && <CircleCheck size={14} />}
              {t(status ? cliStates[status.state] : '正在检查本机登录…')}
            </p>
          </div>
          <button
            type="button"
            title={t('仅检查版本和登录状态，不调用模型。')}
            disabled={!status}
            onClick={() => retry(attempt + 1)}
          >
            <RefreshCw size={14} className={status ? '' : 'animate-spin'} />
            {t('重新检测')}
          </button>
        </div>
        <p className="hint">
          {t('复用本机 ChatGPT 登录，无需 API Key。Codex 会联网并使用账号额度。')}
        </p>
      </section>
      <section className="cli-privacy">
        <h3>
          <LockKeyhole size={15} />
          {t('数据如何发送')}
        </h3>
        <p className="hint">
          {vision
            ? t('截图默认本机识字。选择视觉模型并逐张确认后才发送，临时图片用完即删。')
            : t(
                '启用后，新投喂或重新验真的项目会自动发送原帖、公开元数据和部分 README 或网页正文。',
              )}
        </p>
        <p className="hint">
          {t('CLI 可能附带全局 AGENTS.md。已禁用 Shell、用户 MCP 和插件。检测不调用模型。')}
        </p>
      </section>
      {offline && (
        <div className="callout">
          <CloudOff size={18} />
          {t('离线模式已暂停 Codex CLI。')}
        </div>
      )}
    </>
  )
}
function Toggle({ on, set, label }: { on: boolean; set: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      className="toggle"
      role="switch"
      aria-checked={on}
      aria-label={t(label)}
      onClick={() => set(!on)}
    >
      <span />
    </button>
  )
}
function Secret({
  name,
  secret,
  state,
  change,
}: {
  name: string
  secret?: string
  state: 'stored' | 'env' | 'missing'
  change: (v?: string) => void
}) {
  const [show, set] = useState(false)
  const placeholder =
    state === 'env'
      ? t('由环境变量提供，优先使用环境值')
      : secret === ''
        ? t('保存后移除密钥')
        : state === 'stored'
          ? t('已保存 · 留空保持不变')
          : t('输入密钥，留空则不使用')
  return (
    <div className="setting-field">
      <div className="label-line">
        <span>{name}</span>
        {state === 'stored' && (
          <button type="button" onClick={() => change(secret === '' ? undefined : '')}>
            {secret === '' ? t('撤销移除') : t('移除密钥')}
          </button>
        )}
      </div>
      <div className="secret-row">
        <KeyRound size={15} />
        <input
          aria-label={name}
          autoComplete="new-password"
          type={show ? 'text' : 'password'}
          value={secret || ''}
          placeholder={placeholder}
          onChange={(e) => change(e.target.value || undefined)}
        />
        <button
          type="button"
          className="icon-btn"
          aria-label={show ? t('隐藏输入') : t('显示输入')}
          onClick={() => set(!show)}
        >
          {show ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </div>
    </div>
  )
}
interface Props {
  initial: PublicSettings | null
  page: Page
  close: () => void
  saved: (s: PublicSettings) => void
  notify: Notify
  refresh: () => void
}
export function Settings({ initial, page, close, saved, notify, refresh }: Props) {
  const [data, setData] = useState<PublicSettings | null>(initial)
  const [current, setPage] = useState<Page>(page)
  const [secrets, setSecrets] = useState<SecretChanges>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [clear, setClear] = useState(false)
  const [result, setResult] = useState('')
  const [custom, setCustom] = useState({ text: false, vision: false })
  useEffect(() => {
    if (!initial)
      void api
        .settings()
        .then(setData)
        .catch((e) => setError(explain(e)))
  }, [])
  function secret(key: SecretKey, label: string) {
    return (
      <Secret
        key={key}
        name={t(label)}
        secret={secrets[key]}
        state={data!.credentials[key]}
        change={(v) => setSecrets({ ...secrets, [key]: v })}
      />
    )
  }
  function renderModel(type: 'vision' | 'text', settings: PublicSettings) {
    const model = settings[type]
    const key = type === 'vision' ? 'visionKey' : 'textKey'
    const update = (part: Partial<ModelConfig>) => {
      if (part.baseUrl !== undefined && part.baseUrl !== model.baseUrl)
        setSecrets({ ...secrets, [key]: undefined })
      setData({ ...settings, [type]: { ...model, ...part } })
    }
    const preset = custom[type]
      ? 'custom'
      : presets.find((p) => p.baseUrl === model.baseUrl)?.label || 'custom'
    const label = type === 'vision' ? t('截图识别') : t('文本验真')
    return (
      <div className="form-stack" key={type}>
        <div className="setting-row">
          <div>
            <h3>
              {t('启用')}
              {t(label)}
            </h3>
            <p>
              {type === 'vision'
                ? t('确认后向视觉模型发送截图，识别项目名、地址和卖点。')
                : t('将原帖、项目元数据和部分 README 或网站正文交给模型对照。')}
            </p>
          </div>
          <Toggle
            label={t('启用') + label}
            on={model.enabled}
            set={(enabled) => update({ enabled })}
          />
        </div>
        <div className="model-source" role="group" aria-label={t('模型接入方式')}>
          <button
            type="button"
            aria-pressed={!model.cli}
            onClick={() => update({ cli: undefined })}
          >
            <Plug size={15} />
            {t('兼容 API')}
          </button>
          <button type="button" aria-pressed={!!model.cli} onClick={() => update({ cli: 'codex' })}>
            <Terminal size={15} />
            {t('本机 CLI')}
          </button>
        </div>
        {model.cli === 'codex' ? (
          <CliPanel vision={type === 'vision'} offline={settings.offline} />
        ) : (
          <>
            <div className="setting-field">
              <span>{t('服务提供商')}</span>
              <Select
                label={t('服务提供商')}
                value={preset}
                options={[
                  ...presets.map((p) => ({ value: p.label, label: p.label })),
                  { value: 'custom', label: t('自定义兼容接口') },
                ]}
                set={(v) => {
                  setCustom({ ...custom, [type]: v === 'custom' })
                  const p = presets.find((p) => p.label === v)
                  if (p) update({ baseUrl: p.baseUrl, model: p[type] })
                }}
              />
            </div>
            <label className="setting-field">
              Base URL
              <input
                className="field"
                type="url"
                value={model.baseUrl}
                onChange={(e) => update({ baseUrl: e.target.value })}
                placeholder="https://api.openai.com/v1"
              />
            </label>
            <label className="setting-field">
              {t('模型名称')}
              <input
                className="field"
                value={model.model}
                onChange={(e) => update({ model: e.target.value })}
                placeholder={type === 'vision' ? t('支持图片输入的模型 ID') : t('模型 ID')}
              />
            </label>
            {secret(key, 'API Key')}
            <p className="hint">
              {t('使用 OpenAI 兼容的 Chat Completions 接口。地址变更后需重新输入密钥。')}
              {type === 'vision' ? t('请确认模型支持 image_url 图片输入。') : ''}
              {t('第三方可能按用量计费。')}
            </p>
            {settings.offline && (
              <div className="callout">
                <CloudOff size={18} />
                {t('离线模式只允许连接本机模型。')}
              </div>
            )}
          </>
        )}
      </div>
    )
  }
  async function save() {
    if (!data || busy) return
    setBusy(true)
    setError('')
    const prefs: Preferences = { offline: data.offline, text: data.text, vision: data.vision }
    try {
      saved(await api.save(prefs, secrets))
      close()
      notify(t('设置已保存'))
    } catch (e) {
      setError(explain(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal title={t('设置')} close={close} variant="settings">
      <div className="modal-body form-stack">
        <div className="tabs">
          {channels.map(({ key, label, Icon }) => (
            <button
              key={key}
              aria-pressed={key === current}
              className={key === current ? 'selected' : ''}
              onClick={() => {
                setPage(key)
                setError('')
              }}
            >
              <Icon size={15} />
              {t(label)}
            </button>
          ))}
        </div>
        {current === 'about' ? (
          <About />
        ) : !data ? (
          !error && <Busy />
        ) : current === 'general' ? (
          <>
            <div className="setting-row">
              <div>
                <h3>
                  <CloudOff size={17} />
                  {t('离线模式')}
                </h3>
                <p>{t('暂停新任务的外部请求，仅作本地归档与检索。关闭后可逐项重新验真。')}</p>
              </div>
              <Toggle
                label={t('离线模式')}
                on={data.offline}
                set={(offline) => setData({ ...data, offline })}
              />
            </div>
            <section className="setting-section">
              <h3>
                <GitHub size={18} />
                {t('GitHub 验真')}
              </h3>
              <p className="hint">
                {t('公开仓库可以免 Token 使用。需要更高的 API 配额时，可填写只读凭据。')}
              </p>
              {secret('githubToken', 'GitHub Token')}
            </section>
            <section className="setting-section">
              <h3>
                <Database size={17} />
                {t('本地数据')}
              </h3>
              <p className="hint">
                {t(
                  '默认会向 GitHub 或目标网站查询公开资料。模型请求单独授权，搜索和任务召回始终在本机完成。',
                )}
              </p>
              <div className="path-row">
                <b>{t('数据库')}</b>
                <code>{data.dataPath}</code>
              </div>
              <div className="path-row">
                <b>Skills</b>
                <code>{data.skillPath}</code>
              </div>
              {clear ? (
                <div className="clear-row">
                  <span>{t('只删除未替换的示例？')}</span>
                  <button className="icon-btn" onClick={() => setClear(false)}>
                    <X size={15} />
                  </button>
                  <button
                    className="danger"
                    onClick={async () => {
                      try {
                        const res = await api.clear()
                        refresh()
                        setResult(t('已清除 ') + res.count + t(' 条示例'))
                        setClear(false)
                      } catch (e) {
                        setError(explain(e))
                      }
                    }}
                  >
                    {t('确认清空')}
                  </button>
                </div>
              ) : result ? (
                <Message>{result}</Message>
              ) : (
                <button type="button" className="delete-link" onClick={() => setClear(true)}>
                  <Trash2 size={14} />
                  {t('清空示例数据')}
                </button>
              )}
            </section>
          </>
        ) : (
          renderModel(current, data)
        )}
        {error && <Message error>{error}</Message>}
      </div>
      {current !== 'about' && (
        <div className="modal-actions">
          <small>
            <LockKeyhole size={14} />
            {data?.storage === 'dpapi' ? t('Windows DPAPI 保护密钥') : t('密钥仅保存在本机')}
          </small>
          <button className="secondary" onClick={close}>
            {t('取消')}
          </button>
          <button disabled={busy || !data} onClick={() => void save()} className="primary">
            {busy ? t('保存中…') : t('保存设置')}
          </button>
        </div>
      )}
    </Modal>
  )
}

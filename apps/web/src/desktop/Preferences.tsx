import { t } from '../i18n'
import { useEffect, useRef, useState } from 'react'
import {
  ArrowUpRight,
  Check,
  Command,
  CornerDownLeft,
  Monitor,
  NotepadText,
  Power,
  RotateCcw,
  Scan,
  Smile,
  Sparkles,
} from 'lucide-react'
import { hotkeys, type DesktopPatch, type DesktopState, type PetSize } from '@armory/shared'
import { Modal, Message, Busy } from '../ui'
import { Nox, biteDuration, restDelay, type Mood } from './Nox'
import { command, deskError } from './useDesktop'
import './settings.css'

const sizes: { key: PetSize; title: string }[] = [
  { key: 'small', title: '小' },
  { key: 'medium', title: '中' },
  { key: 'large', title: '大' },
]
export function DesktopPreferences({ state, close }: { state?: DesktopState; close: () => void }) {
  const [error, setError] = useState('')
  const [mood, pose] = useState<Mood>('idle')
  const [locked, lock] = useState(false)
  const [id, next] = useState(0)
  const demo = useRef(0)
  const idle = useRef(0)
  useEffect(() => {
    if (mood !== 'idle') return
    const timer = window.setTimeout(() => pose('peek'), restDelay)
    return () => clearTimeout(timer)
  }, [mood])
  useEffect(
    () => () => {
      clearTimeout(demo.current)
      clearTimeout(idle.current)
    },
    [],
  )
  async function change(patch: DesktopPatch) {
    if (locked) return
    setError('')
    lock(true)
    try {
      await window.armoryDesk!.send({ action: 'configure', patch })
    } catch (e) {
      setError(deskError(e))
    } finally {
      lock(false)
    }
  }
  function example() {
    if (mood === 'eating') return
    next(id + 1)
    pose('eating')
    clearTimeout(idle.current)
    demo.current = window.setTimeout(() => pose('happy'), biteDuration(state?.motion))
    idle.current = window.setTimeout(() => pose('idle'), 2800)
    command({ action: 'demo' })
  }
  function toggle(key: 'visible' | 'login' | 'motion', label: string) {
    return (
      <button
        className="toggle"
        role="switch"
        disabled={locked || (key === 'login' && !state?.installed)}
        aria-label={label}
        aria-checked={state?.[key]}
        onClick={() => void change({ [key]: !state?.[key] })}
      >
        <span />
      </button>
    )
  }
  return (
    <Modal title={t('桌面与快捷键')} close={close} variant="kai-settings">
      <div className="modal-body form-stack">
        {!state ? (
          <Busy />
        ) : (
          <>
            <section className="kai-hero">
              <div
                className="kai-hero-bot"
                onMouseEnter={() => {
                  if (mood === 'peek') pose('idle')
                }}
              >
                <Nox mood={mood} iteration={id} motion={state.motion} />
              </div>
              <div className="kai-hero-copy">
                <span>NOX · VAULT KEEPER</span>
                <h3>{t('嗨，我是 Nox')}</h3>
                <p>
                  {t('闲置 5 秒我会趴下偷看，靠近就起身。')}
                  <br />
                  {t('单击投喂，拖动换位置，右键看菜单。')}
                </p>
                <button onClick={example} disabled={mood === 'eating'}>
                  <Sparkles size={14} />
                  {mood === 'eating'
                    ? t('啊呜…')
                    : mood === 'happy'
                      ? t('再喂一口')
                      : t('试喂一下')}
                </button>
              </div>
            </section>
            <div className="setting-row">
              <div>
                <h3>
                  <Power size={16} />
                  {t('登录时静默启动')}
                </h3>
                <p>
                  {state.installed
                    ? t('登录 Windows 后常驻托盘，自动启动本地服务，不弹出看板。')
                    : t('开发版不会修改 Windows 启动项，安装版可用。')}
                </p>
              </div>
              {toggle('login', t('登录时静默启动'))}
            </div>
            <div className="setting-row">
              <div>
                <h3>
                  <Smile size={16} />
                  {t('显示桌面猫咪')}
                </h3>
                <p>{t('隐藏 Nox 后，托盘和快捷键仍可使用。')}</p>
              </div>
              {toggle('visible', t('显示桌面猫咪'))}
            </div>
            {state.visible && (
              <div className="kai-controls">
                <div className="kai-size" role="group" aria-label={t('Nox 大小')}>
                  {sizes.map((s) => (
                    <button
                      key={s.key}
                      onClick={() => void change({ size: s.key })}
                      aria-pressed={s.key === state.size}
                    >
                      {t(s.title)}
                    </button>
                  ))}
                </div>
                <button className="reset-bot" onClick={() => command({ action: 'reset' })}>
                  <RotateCcw size={13} />
                  {t('归位')}
                </button>
                <span>{t('动画')}</span>
                {toggle('motion', t('Nox 动画'))}
              </div>
            )}
            <div className="kai-keys">
              <h3>
                <Command size={16} />
                {t('全局快捷键')}
              </h3>
              {(['quick', 'snip'] as const).map((key) => {
                const title = key === 'quick' ? t('快速投喂') : t('框选截图')
                return (
                  <div className="kai-key" key={key}>
                    {key === 'quick' ? <NotepadText size={15} /> : <Scan size={15} />}
                    <span>{title}</span>
                    <select
                      aria-label={title + t('快捷键')}
                      value={state[key]}
                      onChange={(e) => void change({ [key]: e.target.value })}
                    >
                      {hotkeys[key].map((code) => (
                        <option key={code} value={code}>
                          {code ? code.split('+').join(' + ') : t('关闭快捷键')}
                        </option>
                      ))}
                    </select>
                    <button
                      className="key-demo"
                      aria-label={t('试用') + title}
                      title={t('试用') + title}
                      onClick={() => command({ action: key })}
                    >
                      <ArrowUpRight size={16} />
                    </button>
                  </div>
                )
              })}
              <p className="hint">
                {t('启动时自动避开占用的组合键。关闭看板后可从托盘再次打开。')}
              </p>
            </div>
            {error && <Message error>{error}</Message>}
            <div className="kai-status">
              <Monitor size={14} />
              Nox Vault {state.version} <span>·</span> 127.0.0.1:{state.port}
            </div>
          </>
        )}
      </div>
      <div className="modal-actions">
        <small>
          <Check size={14} />
          {t('更改立即生效')}
        </small>
        <button className="primary" onClick={close}>
          {t('完成')} <CornerDownLeft size={14} />
        </button>
      </div>
    </Modal>
  )
}

import { ChevronRight } from 'lucide-react'
import { copyright, version } from '../../../package.json'
import { Brand } from './art'
import { t } from './i18n'

export function VaultFooter({ open }: { open: () => void }) {
  return (
    <footer className="shell vault-footer">
      <button type="button" aria-haspopup="dialog" onClick={open}>
        <Brand />
        {t('关于 Nox Vault')}
        <ChevronRight size={14} aria-hidden />
      </button>
      <small>{t(copyright)}</small>
    </footer>
  )
}

export function About() {
  return (
    <section className="vault-about">
      <div className="kai-hero">
        <img src="/brand/mascot.png" alt="" width={112} height={112} />
        <div>
          <h3>
            Nox <strong>Vault</strong>
          </h3>
          <p>{t('本地优先的个人 AI 工具库')}</p>
          <span>v{version}</span>
        </div>
      </div>
      <h3>{t('NOX 个人品牌与版权声明')}</h3>
      <p className="body-copy">{t(copyright)}</p>
    </section>
  )
}

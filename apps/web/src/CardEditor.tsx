import { t } from './i18n'
import { useState } from 'react'
import { riskText, type EditedCard, type Entry, type Risk } from '@armory/shared'
import { Select } from './ui'
import { api } from './api'

function lines(s: string) {
  return s
    .split(/\r?\n/)
    .map((t) => t.trim())
    .filter(Boolean)
}
export function CardEditor({
  entry,
  cancel,
  commit,
  busy,
}: {
  entry: Entry
  cancel: () => void
  commit: (fn: () => Promise<Entry>) => void
  busy: boolean
}) {
  const c = entry.card!
  const [risk, setRisk] = useState<Risk>(c.risk_level)
  function save(data: FormData) {
    const value = (key: string) => String(data.get(key) || '').trim()
    const changes: EditedCard = {
      trigger_scenarios: lines(value('scenarios')),
      capabilities: lines(value('capabilities')),
      tags: value('tags')
        .split(/[，,、]/)
        .map((t) => t.trim())
        .filter(Boolean),
      input: value('input'),
      output: value('output'),
      install_cmd: value('install') || null,
      run_cmd: value('run') || null,
      risk_level: risk,
    }
    commit(() => api.editCard(entry, changes))
  }
  return (
    <form
      className="form-stack card-editor"
      onSubmit={(e) => {
        e.preventDefault()
        save(new FormData(e.currentTarget))
      }}
    >
      <p className="hint">
        {t(
          '保存后会更新本地召回索引和 SKILL.md。已导出的副本需重新同步。重新验真或移出武器库会重建武器卡。',
        )}
      </p>
      <label className="setting-field">
        {t('场景标签（用逗号分隔）')}
        <input className="field" name="tags" defaultValue={entry.tags.join('，')} />
      </label>
      <label className="setting-field">
        {t('触发场景（每行一条）')}
        <textarea
          required
          className="field area"
          rows={3}
          name="scenarios"
          defaultValue={c.trigger_scenarios.join('\n')}
        />
      </label>
      <label className="setting-field">
        {t('核心能力（每行一条）')}
        <textarea
          required
          className="field area"
          rows={2}
          name="capabilities"
          defaultValue={c.capabilities.join('\n')}
        />
      </label>
      <label className="setting-field">
        {t('输入')}
        <input required className="field" name="input" maxLength={400} defaultValue={c.input} />
      </label>
      <label className="setting-field">
        {t('输出')}
        <input required className="field" name="output" maxLength={400} defaultValue={c.output} />
      </label>
      <label className="setting-field">
        {t('安装命令')}
        <input
          autoComplete="off"
          className="field"
          name="install"
          maxLength={400}
          defaultValue={c.install_cmd || ''}
          placeholder={t('没有可靠示例时留空')}
        />
      </label>
      <label className="setting-field">
        {t('运行命令')}
        <input
          autoComplete="off"
          className="field"
          name="run"
          maxLength={400}
          defaultValue={c.run_cmd || ''}
          placeholder={t('请勿写入密钥和私密数据')}
        />
      </label>
      <div className="setting-field">
        <span>{t('风险等级')}</span>
        <Select
          label={t('风险等级')}
          value={risk}
          set={setRisk}
          options={(Object.keys(riskText) as Risk[]).map((v) => ({
            value: v,
            label: t(riskText[v]),
          }))}
        />
        <p className="hint">{t('含运行命令时自动标记为执行外部代码。保存不会运行命令。')}</p>
      </div>
      <div className="flex justify-end gap-3">
        <button type="button" className="secondary" onClick={cancel}>
          {t('取消编辑')}
        </button>
        <button type="submit" className="primary" disabled={busy}>
          {t('保存武器卡')}
        </button>
      </div>
    </form>
  )
}

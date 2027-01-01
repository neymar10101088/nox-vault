import { useSyncExternalStore } from 'react'
import { english } from './en'

export type Language = 'zh' | 'en'
const key = 'nox-language'
let current: Language = 'zh'
const listeners = new Set<() => void>()
export function t(text: string | undefined | null): string {
  if (!text) return ''
  return current === 'en' && Object.hasOwn(english, text) ? english[text]! : text
}
export const language = () => current
export const englishMode = () => current === 'en'
export function useLanguage() {
  return useSyncExternalStore((cb) => {
    listeners.add(cb)
    return () => {
      listeners.delete(cb)
    }
  }, language)
}
export function applyLanguage(lang: Language) {
  const next = lang === 'en' ? 'en' : 'zh'
  document.documentElement.lang = next === 'en' ? 'en' : 'zh-CN'
  if (!window.armoryDesk)
    document.title =
      next === 'en' ? 'Nox Vault · Personal AI toolkit' : 'Nox Vault · 个人 AI 工具库'
  if (localStorage.getItem(key) !== next) localStorage.setItem(key, next)
  if (current === next) return
  current = next
  for (const fn of listeners) fn()
}
export function initLanguage() {
  applyLanguage(localStorage.getItem(key) === 'en' ? 'en' : 'zh')
  window.addEventListener('storage', (e) => {
    if (e.key === key) applyLanguage(e.newValue === 'en' ? 'en' : 'zh')
  })
}
export function switchLanguage() {
  const prev = current
  const next = current === 'en' ? 'zh' : 'en'
  applyLanguage(next)
  if (window.armoryDesk)
    void window.armoryDesk
      .send({ action: 'configure', patch: { language: next } })
      .catch(() => applyLanguage(prev))
}
export function warning(text: string) {
  return current === 'zh'
    ? text
    : text
        .split(/(?<=。)/u)
        .map(t)
        .join(' ')
        .trim()
}
export function matchReason(text: string) {
  if (current === 'zh') return text
  return text
    .split(' · ')
    .map((part) => part.split('、').map(t).join(', '))
    .join(' · ')
}

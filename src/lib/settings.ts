import { DEFAULT_PERIOD, type Period } from './types'

export interface Settings {
  name: string
  period: Period
  theme: 'system' | 'light' | 'dark'
  reminders: boolean
  hideAmounts: boolean
  firstUse: number
  lastBackup: number | null
}

const KEY = 'et-settings'

export function loadSettings(): Settings {
  const defaults: Settings = {
    name: '',
    period: DEFAULT_PERIOD,
    theme: 'system',
    reminders: true,
    hideAmounts: false,
    firstUse: Date.now(),
    lastBackup: null,
  }
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }
  } catch {
    return defaults
  }
}

export function saveSettings(settings: Settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings))
  } catch {
    /* storage blocked: the app shows a warning from the record store */
  }
}

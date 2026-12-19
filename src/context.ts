// Shape of what screens receive from App, plus small browser helpers.
import type { Settings } from './lib/settings'
import type { Mode } from './lib/store'
import type { Rec, RecordType } from './lib/types'

export type Tab = 'home' | 'plan' | 'money' | 'analytics' | 'settings' | 'import'

export type SheetState = { type: RecordType; note?: string; category?: string; editing?: Rec }

export interface App {
  records: Rec[]
  settings: Settings
  now: number
  mode: Mode
  save(records: Rec[]): Promise<boolean>
  remove(record: Rec): Promise<void>
  replaceAll(records: Rec[]): Promise<boolean>
  update(patch: Partial<Settings>): void
  openSheet(state: SheetState): void
  go(tab: Tab): void
  toast(text: string): void
  exportFile(format: 'csv' | 'json'): Promise<void>
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const area = document.createElement('textarea')
    area.value = text
    document.body.append(area)
    area.select()
    const ok = document.execCommand('copy')
    area.remove()
    return ok
  }
}

/** Save a file. iPhone gets the share sheet ("Save to Files"), which is reliable in installed apps. */
export async function downloadFile(name: string, content: string, type: string): Promise<boolean> {
  const file = new File([content], name, { type })
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent)
  if (ios && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return true
    } catch (error) {
      if ((error as Error).name === 'AbortError') return false
    }
  }
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return true
}

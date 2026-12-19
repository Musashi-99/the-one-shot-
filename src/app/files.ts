// Small browser helpers: clipboard, downloads, voice typing.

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

interface Recognition {
  lang: string
  onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void
  onerror: () => void
  start(): void
}
const speech = (globalThis as unknown as Record<string, (new () => Recognition) | undefined>)
const Recognizer = speech.SpeechRecognition ?? speech.webkitSpeechRecognition

export const canDictate = Boolean(Recognizer)
export function dictate(onText: (text: string) => void, onError: () => void) {
  if (!Recognizer) return
  const r = new Recognizer()
  r.lang = 'en-IN'
  r.onresult = (e) => onText(Array.from(e.results, (x) => x[0].transcript).join(' '))
  r.onerror = onError
  r.start()
}

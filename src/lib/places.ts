// Places on a trip: read what Google Maps "Share" gives you, and build the link to open.
import type { TripItem } from './types'

/** Split pasted text into a web link and the place name, when either can be found. */
export function readMapPaste(text: string): { url?: string; name?: string } {
  const found = /(https?:\/\/\S+|(?:maps\.app\.goo\.gl|goo\.gl\/maps|(?:www\.)?google\.[a-z.]+\/maps)\S*)/i.exec(text)
  if (!found) return {}
  const url = /^https?:/i.test(found[0]) ? found[0] : `https://${found[0]}`
  let name: string | undefined = text.replace(found[0], '').trim().split('\n')[0].trim()
  const inUrl = /\/maps\/place\/([^/@?]+)/.exec(url)?.[1]
  if (!name && inUrl) {
    try {
      name = decodeURIComponent(inUrl.replace(/\+/g, ' '))
    } catch {
      name = undefined
    }
  }
  return { url, name: name || undefined }
}

/** Where "Go" leads. Only web addresses are ever opened, even from a restored or synced file. */
export function mapLink(item: Pick<TripItem, 'mapUrl' | 'place'>): string | undefined {
  if (typeof item.mapUrl === 'string' && /^https?:\/\//i.test(item.mapUrl)) return item.mapUrl
  return item.place ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(item.place)}` : undefined
}

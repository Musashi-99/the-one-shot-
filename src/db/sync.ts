// Optional sync through a private Gist in the user's own GitHub account.
// Everything is compressed and encrypted on the device before it is uploaded.
// Loaded only when sync is turned on.
import { useSyncExternalStore } from 'react'
import { exportBackup, parseBackup } from './backup'
import { fingerprint, mergeCopies, type Copy } from './merge'
import { applySync, localCopy, SYNC_KEY } from './store'
import type { Settings } from '../lib/types'

const API = 'https://api.github.com'
const FILE = 'life-hub-sync.json'
const ITERATIONS = 310_000

interface Config {
  token: string
  passphrase: string
  gistId?: string
}
interface Sealed {
  v: 1
  salt: string
  iv: string
  data: string
}

const readConfig = (): Config | null => {
  try {
    return JSON.parse(localStorage.getItem(SYNC_KEY) ?? 'null') as Config | null
  } catch {
    return null
  }
}
const writeConfig = (config: Config) => localStorage.setItem(SYNC_KEY, JSON.stringify(config))

// ---- status, for the Settings screen ----
let status = { busy: false, last: 0, error: '' }
const listeners = new Set<() => void>()
const setStatus = (patch: Partial<typeof status>) => {
  status = { ...status, ...patch }
  listeners.forEach((fn) => fn())
}
export const useSync = () =>
  useSyncExternalStore(
    (fn) => {
      listeners.add(fn)
      return () => void listeners.delete(fn)
    },
    () => status,
  )

// ---- encryption ----
const toBase64 = (bytes: Uint8Array) => {
  let text = ''
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(text)
}
const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0))
const pipe = async (bytes: BufferSource, stream: CompressionStream | DecompressionStream) =>
  new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer())

let cached: { id: string; key: CryptoKey } | null = null
async function keyFor(passphrase: string, salt: string) {
  const id = `${salt}:${passphrase}`
  if (cached?.id === id) return cached.key
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey'])
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: fromBase64(salt), iterations: ITERATIONS },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
  cached = { id, key }
  return key
}

async function seal(text: string, passphrase: string, salt = toBase64(crypto.getRandomValues(new Uint8Array(16)))) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const packed = await pipe(new TextEncoder().encode(text), new CompressionStream('gzip'))
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyFor(passphrase, salt), packed)
  return JSON.stringify({ v: 1, salt, iv: toBase64(iv), data: toBase64(new Uint8Array(data)) } satisfies Sealed)
}

async function open(sealed: Sealed, passphrase: string) {
  let packed: ArrayBuffer
  try {
    packed = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(sealed.iv) }, await keyFor(passphrase, sealed.salt), fromBase64(sealed.data))
  } catch {
    throw new Error('The passphrase does not match the one used on your other device.')
  }
  return new TextDecoder().decode(await pipe(packed, new DecompressionStream('gzip')))
}

// ---- GitHub ----
async function github(token: string, path: string, init?: RequestInit) {
  const response = await fetch(API + path, {
    ...init,
    cache: 'no-store',
    headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}` },
  })
  if (response.status === 401) throw new Error('GitHub did not accept the token. It may be wrong or expired.')
  if (response.status === 403 || response.status === 404) throw new Error('The token cannot use Gists. Create it with the "gist" permission.')
  if (!response.ok) throw new Error(`GitHub is not available (${response.status}). Will try again.`)
  return response.json() as Promise<unknown>
}

interface Gist {
  id: string
  created_at: string
  files: Record<string, { content?: string; truncated?: boolean; raw_url: string } | undefined>
}

async function findGist(token: string): Promise<string | undefined> {
  const found: Gist[] = []
  for (let page = 1; page <= 5; page++) {
    const list = (await github(token, `/gists?per_page=100&page=${page}`)) as Gist[]
    found.push(...list.filter((g) => g.files[FILE]))
    if (list.length < 100) break
  }
  // the oldest, so two devices that both created one still agree
  return found.sort((a, b) => a.created_at.localeCompare(b.created_at))[0]?.id
}

const body = (content: string) => JSON.stringify({ description: 'Life Hub sync (encrypted)', public: false, files: { [FILE]: { content } } })

// ---- what travels ----
function encode(copy: Copy) {
  const settings = { name: copy.shared.name, dailyPlan: copy.shared.dailyPlan } as Settings
  return JSON.stringify({ ...(JSON.parse(exportBackup(copy.tables, settings)) as object), gone: copy.gone, sharedAt: copy.shared.sharedAt })
}

function decode(text: string): Copy {
  const { tables, settings } = parseBackup(text) // validates every row
  const extra = JSON.parse(text) as { gone?: Copy['gone']; sharedAt?: number }
  return { tables, gone: extra.gone ?? {}, shared: { name: settings.name ?? '', dailyPlan: settings.dailyPlan, sharedAt: extra.sharedAt ?? 0 } }
}

async function exchange(config: Config) {
  let gistId = config.gistId ?? (await findGist(config.token))
  if (!gistId) {
    const content = await seal(encode(localCopy()), config.passphrase)
    gistId = ((await github(config.token, '/gists', { method: 'POST', body: body(content) })) as Gist).id
    writeConfig({ ...config, gistId })
    return
  }
  const gist = (await github(config.token, `/gists/${gistId}`)) as Gist
  const file = gist.files[FILE]
  if (!file) throw new Error('The sync file is missing. Turn sync off and on again.')
  const raw = file.truncated ? await (await fetch(file.raw_url, { cache: 'no-store' })).text() : file.content!
  const sealed = JSON.parse(raw) as Sealed
  const remote = decode(await open(sealed, config.passphrase))
  // merge and apply in one go, so nothing typed meanwhile is lost
  const merged = mergeCopies(localCopy(), remote, Date.now())
  const applied = applySync(merged)
  writeConfig({ ...config, gistId })
  await applied
  if (fingerprint(merged) !== fingerprint(remote))
    await github(config.token, `/gists/${gistId}`, { method: 'PATCH', body: body(await seal(encode(merged), config.passphrase, sealed.salt)) })
}

let running: Promise<void> | null = null
/** Bring this device and the shared copy level. */
export function syncNow(): Promise<void> {
  return (running ??= (async () => {
    const config = readConfig()
    if (!config) return
    setStatus({ busy: true })
    try {
      await exchange(config)
      setStatus({ busy: false, last: Date.now(), error: '' })
    } catch (error) {
      console.warn('Sync failed', error)
      const offline = error instanceof TypeError
      setStatus({ busy: false, error: offline ? 'No connection. Will try again.' : (error as Error).message })
    }
  })().finally(() => (running = null)))
}

let started = false
/** Sync now, after every change, on returning to the app and once a minute while it is open. */
export function startSync() {
  if (!started) {
    started = true
    let timer = 0
    window.addEventListener('lh-changed', () => {
      clearTimeout(timer)
      timer = window.setTimeout(() => void syncNow(), 3000)
    })
    window.addEventListener('online', () => void syncNow())
    document.addEventListener('visibilitychange', () => void syncNow())
    setInterval(() => !document.hidden && void syncNow(), 60_000)
  }
  return syncNow()
}

export const syncIsOn = () => readConfig() !== null

export async function turnOnSync(token: string, passphrase: string) {
  writeConfig({ token, passphrase })
  await startSync()
  if (status.error) {
    const message = status.error
    turnOffSync()
    throw new Error(message)
  }
}

export function turnOffSync() {
  localStorage.removeItem(SYNC_KEY)
  cached = null
  setStatus({ busy: false, last: 0, error: '' })
}

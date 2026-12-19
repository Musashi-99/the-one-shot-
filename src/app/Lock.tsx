// Optional PIN screen. It keeps casual snoopers out; it does not encrypt the data.
import { Lock as LockIcon } from 'lucide-react'
import { useState, type FormEvent } from 'react'

const hex = (bytes: ArrayBuffer | Uint8Array) => Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('')

export async function hashPin(pin: string, salt = hex(crypto.getRandomValues(new Uint8Array(16)))) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 100_000 }, key, 256)
  return { salt, hash: hex(bits) }
}

export default function Lock({ lock, onOpen }: { lock: { salt: string; hash: string }; onOpen(): void }) {
  const [pin, setPin] = useState('')
  const [wrong, setWrong] = useState(false)
  async function submit(e: FormEvent) {
    e.preventDefault()
    if ((await hashPin(pin, lock.salt)).hash === lock.hash) return onOpen()
    setWrong(true)
    setPin('')
  }
  return (
    <main className="shell grid place-content-center text-center">
      <LockIcon className="mx-auto mb-3 text-brand" size={40} aria-hidden />
      <h1 className="mb-4 text-xl font-semibold">Enter your PIN</h1>
      <form onSubmit={submit}>
        <input className="field text-center !text-2xl tracking-[0.5em]" type="password" inputMode="numeric" autoComplete="off" autoFocus aria-label="PIN" value={pin} onChange={(e) => setPin(e.target.value)} />
        {wrong && <p role="alert" className="mt-2 text-sm text-expense">That PIN is not right.</p>}
        <button className="btn btn-primary mt-3 w-full">Unlock</button>
      </form>
    </main>
  )
}

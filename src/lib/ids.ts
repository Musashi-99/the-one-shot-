const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'

/** ULID: sortable by creation time and safe to merge between backups. */
export function newId(now = Date.now()): string {
  let time = ''
  for (let i = 0, t = now; i < 10; i++, t = Math.floor(t / 32)) time = ALPHABET[t % 32] + time
  return time + Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => ALPHABET[b % 32]).join('')
}

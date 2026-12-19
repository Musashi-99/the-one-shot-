// Draws the app icon (a stack of coins on green) and writes the PNG/SVG files into public/.
import { writeFileSync } from 'node:fs'
import { crc32, deflateSync } from 'node:zlib'

const GREEN_TOP = [34, 140, 82]
const GREEN_BOTTOM = [15, 61, 42]
// coins in a 100 x 100 box: [centre x, top y]
const COINS = [[50, 60], [50, 47], [50, 34]]
const RX = 24
const RY = 9
const THICK = 8

const inEllipse = (x, y, cx, cy) => ((x - cx) / RX) ** 2 + ((y - cy) / RY) ** 2 <= 1
const inCoin = (x, y, cx, top) =>
  inEllipse(x, y, cx, top) || inEllipse(x, y, cx, top + THICK) || (Math.abs(x - cx) <= RX && y >= top && y <= top + THICK)

function colorAt(x, y, rounded) {
  if (rounded) {
    const dx = Math.max(22 - x, 0, x - 78)
    const dy = Math.max(22 - y, 0, y - 78)
    if (dx * dx + dy * dy > 22 * 22) return [0, 0, 0, 0]
  }
  let color = GREEN_TOP.map((c, i) => c + ((GREEN_BOTTOM[i] - c) * (x + y)) / 200)
  for (const [cx, top] of COINS) {
    // a thin green gap separates the coins
    if (inCoin(x, y, cx, top + 3)) color = GREEN_BOTTOM
    if (inCoin(x, y, cx, top)) color = inEllipse(x, y, cx, top) ? [255, 255, 255] : [205, 236, 216]
  }
  return [...color, 255]
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data])
  const out = Buffer.alloc(body.length + 8)
  out.writeUInt32BE(data.length, 0)
  body.copy(out, 4)
  out.writeUInt32BE(crc32(body), body.length + 4)
  return out
}

function png(size, { rounded = false, scale = 1 } = {}) {
  const raw = Buffer.alloc(size * (size * 4 + 1))
  for (let py = 0; py < size; py++)
    for (let px = 0; px < size; px++) {
      const sum = [0, 0, 0, 0]
      for (let sx = 0; sx < 3; sx++)
        for (let sy = 0; sy < 3; sy++) {
          const x = ((px + (sx + 0.5) / 3) / size) * 100
          const y = ((py + (sy + 0.5) / 3) / size) * 100
          colorAt(50 + (x - 50) / scale, 50 + (y - 50) / scale, rounded).forEach((v, i) => (sum[i] += v))
        }
      sum.forEach((v, i) => (raw[py * (size * 4 + 1) + 1 + px * 4 + i] = Math.round(v / 9)))
    }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(size, 0)
  header.writeUInt32BE(size, 4)
  header[8] = 8
  header[9] = 6
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

writeFileSync('public/icon-192.png', png(192, { rounded: true }))
writeFileSync('public/icon-512.png', png(512, { rounded: true }))
writeFileSync('public/icon-maskable-512.png', png(512, { scale: 0.85 }))
writeFileSync('public/apple-touch-icon.png', png(180))

const coins = COINS.map(
  ([cx, top]) =>
    `<path d="M${cx - RX} ${top}v${THICK}a${RX} ${RY} 0 0 0 ${RX * 2} 0v-${THICK}" fill="#cdecd8"/><ellipse cx="${cx}" cy="${top}" rx="${RX}" ry="${RY}" fill="#fff" stroke="#0f3d2a"/>`,
).join('')
writeFileSync(
  'public/favicon.svg',
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="22" fill="#1b6b45"/>${coins}</svg>\n`,
)

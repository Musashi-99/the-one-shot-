export function parseDelimited(text: string, delimiter: string, maxRows = Infinity): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c !== '"') cell += c
      else if (text[i + 1] === '"') {
        cell += '"'
        i++
      } else quoted = false
    } else if (c === '"' && cell.trim() === '') {
      quoted = true
      cell = ''
    } else if (c === delimiter) {
      row.push(cell)
      cell = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      row.push(cell)
      rows.push(row)
      if (rows.length >= maxRows) return rows
      row = []
      cell = ''
    } else cell += c
  }
  if (cell !== '' || row.length) rows.push([...row, cell])
  return rows
}

/** Pick the delimiter that splits the most rows into the same number of columns. */
export function detectDelimiter(text: string): string {
  let best = ','
  let bestScore = 0
  for (const d of [',', ';', '\t', '|']) {
    const counts = new Map<number, number>()
    for (const r of parseDelimited(text, d, 30)) if (r.length > 1) counts.set(r.length, (counts.get(r.length) ?? 0) + 1)
    for (const [cols, n] of counts) {
      const score = n * 100 + cols
      if (score > bestScore) {
        best = d
        bestScore = score
      }
    }
  }
  return best
}

export const toCSV = (rows: string[][]) =>
  rows
    .map((r) => r.map((c) => (/[",\r\n;\t|]|^\s|\s$/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(','))
    .join('\r\n') + '\r\n'

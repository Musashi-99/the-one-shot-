// A small, safe markdown view. It builds React elements only, so typed text can never become HTML.
import type { ReactNode } from 'react'

const INLINE = /(\*\*[^*\n]+\*\*|\*[^*\n]+\*|_[^_\n]+_|`[^`\n]+`|\[[^\]\n]+\]\((?:https?:\/\/|mailto:|tel:)[^)\s]+\)|https?:\/\/[^\s<>)]+)/g

const link = (href: string, label: string, key: number) => (
  <a key={key} href={href} target="_blank" rel="noopener noreferrer">{label}</a>
)

export function inline(text: string): ReactNode[] {
  return text.split(INLINE).map((part, i) => {
    if (i % 2 === 0) return part
    if (part.startsWith('**')) return <strong key={i}>{part.slice(2, -2)}</strong>
    if (part.startsWith('`')) return <code key={i}>{part.slice(1, -1)}</code>
    if (part.startsWith('[')) {
      const [, label, href] = /^\[([^\]]+)\]\((.+)\)$/.exec(part)!
      return link(href, label, i)
    }
    if (part.startsWith('http')) return link(part, part, i)
    return <em key={i}>{part.slice(1, -1)}</em>
  })
}

const CHECK = /^(\s*[-*]\s*|\s*)\[( |x|X)?\]\s?(.*)$/

/** Flip the checkbox on one line of the source. */
export function toggleCheck(body: string, line: number): string {
  const lines = body.split('\n')
  const m = CHECK.exec(lines[line] ?? '')
  if (m) lines[line] = `${m[1]}[${m[2] && m[2] !== ' ' ? ' ' : 'x'}] ${m[3]}`
  return lines.join('\n')
}

export function Markdown({ body, onToggle }: { body: string; onToggle(line: number): void }) {
  const out: ReactNode[] = []
  let list: { ordered: boolean; items: ReactNode[] } | null = null
  const flush = () => {
    if (!list) return
    const Tag = list.ordered ? 'ol' : 'ul'
    out.push(<Tag key={`l${out.length}`}>{list.items}</Tag>)
    list = null
  }
  body.split('\n').forEach((line, i) => {
    const check = CHECK.exec(line)
    const bullet = /^\s*[-*]\s+(.*)$/.exec(line)
    const number = /^\s*\d+[.)]\s+(.*)$/.exec(line)
    const heading = /^(#{1,6})\s+(.*)$/.exec(line)
    if (check) {
      flush()
      const done = !!check[2] && check[2] !== ' '
      out.push(
        <label key={i} className="flex min-h-11 items-center gap-3">
          <input type="checkbox" className="check" checked={done} onChange={() => onToggle(i)} />
          <span className={done ? 'text-muted line-through' : ''}>{inline(check[3])}</span>
        </label>,
      )
    } else if (bullet || number) {
      const ordered = !bullet
      if (list && list.ordered !== ordered) flush()
      list ??= { ordered, items: [] }
      list.items.push(<li key={i}>{inline((bullet ?? number)![1])}</li>)
    } else {
      flush()
      if (heading) {
        const Tag = heading[1].length === 1 ? 'h2' : 'h3'
        out.push(<Tag key={i}>{inline(heading[2])}</Tag>)
      } else if (/^\s*(---|\*\*\*)\s*$/.test(line)) out.push(<hr key={i} />)
      else if (line.trim()) out.push(<p key={i}>{inline(line)}</p>)
    }
  })
  flush()
  return <div className="md">{out}</div>
}

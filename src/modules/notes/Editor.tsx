// Full-screen note editor with autosave and a toolbar above the keyboard.
import {
  Bold, CheckSquare, Copy, Eye, Hash, Heading, Italic, LayoutTemplate, Link2, List, Mail, Mic, Minus, MoreHorizontal, Pencil, X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { fmtDateTime } from '../../lib/dates'
import { newId } from '../../lib/ids'
import { Markdown, toggleCheck } from '../../lib/markdown'
import type { Link as ItemLink, Note } from '../../lib/types'
import { getState, save, useStore } from '../../db/store'
import { canDictate, copyText, dictate, downloadFile } from '../../app/files'
import { remove, toast } from '../../app/overlay'
import { Sheet, TopBar, toTags } from '../../app/ui'
import { noteTitle, TEMPLATES } from './model'

export default function Editor() {
  const { id } = useParams()
  const { data } = useStore()
  const note = data.notes.find((n) => n.id === id)
  if (!note)
    return (
      <>
        <TopBar title="Note" back="/notes" />
        <p className="text-muted">This note was deleted.</p>
      </>
    )
  return <NoteForm note={note} />
}

function NoteForm({ note }: { note: Note }) {
  const navigate = useNavigate()
  const { data } = useStore()
  const [title, setTitle] = useState(note.title)
  const [body, setBody] = useState(note.body)
  const [preview, setPreview] = useState(false)
  const [saved, setSaved] = useState(false)
  const [sheet, setSheet] = useState<'menu' | 'template' | 'link' | null>(null)
  const [tag, setTag] = useState('')
  const area = useRef<HTMLTextAreaElement>(null)
  const pending = useRef<{ title: string; body: string } | null>(null)
  const timer = useRef(0)

  // the latest stored row, so autosave never overwrites pins or tags changed meanwhile
  const current = () => getState().data.notes.find((n) => n.id === note.id)
  const patch = (changes: Partial<Note>) => {
    const row = current()
    if (row) void save('notes', { ...row, ...changes })
  }
  const flush = () => {
    clearTimeout(timer.current)
    if (!pending.current) return
    patch(pending.current)
    pending.current = null
    setSaved(true)
  }
  const edit = (nextTitle: string, nextBody: string) => {
    setTitle(nextTitle)
    setBody(nextBody)
    setSaved(false)
    pending.current = { title: nextTitle, body: nextBody }
    clearTimeout(timer.current)
    timer.current = window.setTimeout(flush, 500)
  }

  useEffect(() => {
    const onHide = () => flush()
    window.addEventListener('pagehide', onHide)
    document.addEventListener('visibilitychange', onHide)
    return () => {
      window.removeEventListener('pagehide', onHide)
      document.removeEventListener('visibilitychange', onHide)
      flush()
      // a note left completely empty is not worth keeping
      const row = current()
      if (row && !row.title && !row.body.trim() && !row.tags.length) void save('notes', { ...row, deletedAt: Date.now() })
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  /** Wrap the selection, or start the current line with `before`. */
  function insert(before: string, after = '', line = false) {
    const el = area.current!
    const { selectionStart: from, selectionEnd: to } = el
    const at = line ? body.lastIndexOf('\n', from - 1) + 1 : from
    const middle = body.slice(at, Math.max(at, to))
    edit(title, body.slice(0, at) + before + middle + after + body.slice(Math.max(at, to)))
    requestAnimationFrame(() => {
      el.focus()
      const caret = to + before.length
      el.setSelectionRange(from + before.length, caret)
    })
  }

  const tools: [string, typeof Bold, () => void][] = [
    ['Bold', Bold, () => insert('**', '**')],
    ['Italic', Italic, () => insert('*', '*')],
    ['Heading', Heading, () => insert('## ', '', true)],
    ['Bullet list', List, () => insert('- ', '', true)],
    ['Checklist', CheckSquare, () => insert('- [ ] ', '', true)],
    ['Link', Link2, () => insert('[', '](https://)')],
    ['Hashtag', Hash, () => insert('#')],
    ['Divider', Minus, () => insert('\n---\n')],
    ['Template', LayoutTemplate, () => setSheet('template')],
    ...(canDictate
      ? [['Dictate', Mic, () => dictate((t) => edit(title, `${body}${body && !body.endsWith(' ') ? ' ' : ''}${t}`), () => toast('Voice typing is not available right now'))] as [string, typeof Bold, () => void]]
      : []),
  ]

  const addTag = () => {
    const tags = toTags(tag)
    if (tags.length) patch({ tags: [...new Set([...note.tags, ...tags])] })
    setTag('')
  }
  const linkName = (l: ItemLink) => {
    const item =
      l.type === 'trip' ? data.trips.find((t) => t.id === l.id) : l.type === 'task' ? data.tasks.find((t) => t.id === l.id) : data.notes.find((n) => n.id === l.id)
    if (!item) return '(deleted)'
    return 'name' in item ? `${item.emoji} ${item.name}` : 'body' in item ? noteTitle(item) : item.title
  }
  const linkTo = (l: ItemLink) => (l.type === 'trip' ? `/trips/${l.id}` : l.type === 'task' ? `/tasks?task=${l.id}` : `/notes/${l.id}`)
  const words = body.trim() ? body.trim().split(/\s+/).length : 0

  return (
    <>
      <TopBar title="" back="/notes">
        <span className={`text-xs text-muted transition-opacity ${saved ? '' : 'opacity-0'}`} role="status">Saved</span>
        <button className="round press" aria-pressed={preview} aria-label={preview ? 'Edit' : 'Preview'} onClick={() => { flush(); setPreview(!preview) }}>
          {preview ? <Pencil size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
        </button>
        <button className="round press" aria-label="Note menu" onClick={() => setSheet('menu')}>
          <MoreHorizontal size={20} aria-hidden />
        </button>
      </TopBar>

      <input className="min-h-12 w-full bg-transparent text-[22px] font-bold outline-offset-2" aria-label="Title" placeholder="Title" value={title} onChange={(e) => edit(e.target.value, body)} />

      <div className="flex flex-wrap items-center gap-2 py-1">
        {note.tags.map((t) => (
          <button key={t} className="chip tint-notes" aria-label={`Remove tag ${t}`} onClick={() => patch({ tags: note.tags.filter((x) => x !== t) })}>
            #{t} <X size={14} aria-hidden />
          </button>
        ))}
        {note.links.map((l) => (
          <span key={`${l.type}${l.id}`} className="chip !border-line !bg-transparent !pr-0">
            <Link to={linkTo(l)} className="max-w-40 truncate">{linkName(l)}</Link>
            <button className="grid size-11 place-items-center" aria-label={`Remove link ${linkName(l)}`} onClick={() => patch({ links: note.links.filter((x) => x !== l) })}>
              <X size={14} aria-hidden />
            </button>
          </span>
        ))}
        <input className="field !min-h-11 !w-24" aria-label="Add tag" placeholder="+ tag" value={tag} onChange={(e) => setTag(e.target.value)} onBlur={addTag} onKeyDown={(e) => e.key === 'Enter' && addTag()} />
        <button className="chip" onClick={() => setSheet('link')}>+ link</button>
      </div>
      <p className="mb-2 text-xs text-muted">{fmtDateTime(note.updatedAt ?? Date.now())} · {words} {words === 1 ? 'word' : 'words'}</p>

      {preview ? (
        <Markdown body={body} onToggle={(line) => edit(title, toggleCheck(body, line))} />
      ) : (
        <textarea ref={area} className="note-body" aria-label="Note" placeholder="Start writing…" value={body} onChange={(e) => edit(title, e.target.value)} />
      )}

      {!preview && (
        <div className="toolbar" role="toolbar" aria-label="Formatting">
          {note.isSnippet && (
            <>
              <button className="flex-none !w-auto gap-1 px-3 font-semibold text-brand" onClick={async () => toast((await copyText(body)) ? 'Copied!' : 'Copy blocked')}>
                <Copy size={18} aria-hidden /> Copy
              </button>
              <a className="flex-none" aria-label="Open in mail app" href={`mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`}>
                <Mail size={20} aria-hidden />
              </a>
            </>
          )}
          {tools.map(([label, Icon, run]) => (
            // keep the keyboard open while tapping tools
            <button key={label} aria-label={label} onPointerDown={(e) => e.preventDefault()} onClick={run}>
              <Icon size={20} strokeWidth={1.5} aria-hidden />
            </button>
          ))}
        </div>
      )}

      {sheet === 'template' && (
        <Sheet title="Templates" onClose={() => setSheet(null)}>
          <div className="grid gap-2">
            {TEMPLATES.map(([name, text]) => (
              <button key={name} className="btn btn-secondary" onClick={() => { edit(title || (name === 'Blank' ? '' : name), body ? `${body}\n\n${text}` : text); setSheet(null) }}>
                {name}
              </button>
            ))}
          </div>
        </Sheet>
      )}

      {sheet === 'link' && (
        <Sheet title="Link to" onClose={() => setSheet(null)}>
          <ul className="grid gap-1">
            {[
              ...data.trips.map((t) => ({ type: 'trip' as const, id: t.id, label: `${t.emoji} ${t.name}` })),
              ...data.tasks.filter((t) => t.status !== 'done').map((t) => ({ type: 'task' as const, id: t.id, label: t.title })),
              ...data.notes.filter((n) => n.id !== note.id).map((n) => ({ type: 'note' as const, id: n.id, label: noteTitle(n) })),
            ]
              .filter((x) => !note.links.some((l) => l.id === x.id))
              .slice(0, 50)
              .map((x) => (
                <li key={x.id}>
                  <button className="flex min-h-12 w-full items-center gap-2 text-left" onClick={() => { patch({ links: [...note.links, { type: x.type, id: x.id }] }); setSheet(null) }}>
                    <span className="caps w-12 flex-none text-muted">{x.type}</span>
                    <span className="min-w-0 truncate">{x.label}</span>
                  </button>
                </li>
              ))}
          </ul>
          {!data.trips.length && !data.tasks.length && data.notes.length < 2 && <p className="text-sm text-muted">Nothing to link yet.</p>}
        </Sheet>
      )}

      {sheet === 'menu' && (
        <Sheet title="Note" onClose={() => setSheet(null)}>
          <div className="grid gap-2">
            <button className="btn btn-secondary" onClick={() => { patch({ pinned: !note.pinned }); setSheet(null) }}>{note.pinned ? 'Unpin' : 'Pin'}</button>
            <button className="btn btn-secondary" onClick={() => { patch({ isSnippet: !note.isSnippet }); setSheet(null) }}>{note.isSnippet ? 'Not a snippet' : 'Use as snippet'}</button>
            <button className="btn btn-secondary" onClick={() => { patch({ archived: !note.archived }); setSheet(null) }}>{note.archived ? 'Unarchive' : 'Archive'}</button>
            <button className="btn btn-secondary" onClick={async () => { flush(); const copy = newId(); await save('notes', { ...current()!, id: copy, createdAt: undefined, pinned: false }); setSheet(null); void navigate(`/notes/${copy}`) }}>
              Duplicate
            </button>
            <button className="btn btn-secondary" onClick={() => { void downloadFile(`${noteTitle({ ...note, title, body }).replace(/[^\p{L}\p{N} _-]/gu, '').slice(0, 40) || 'note'}.md`, `# ${title}\n\n${body}`, 'text/markdown'); setSheet(null) }}>
              Export .md
            </button>
            <button className="btn btn-danger" onClick={() => { flush(); void remove('notes', 'note', current()!); void navigate('/notes', { replace: true }) }}>Delete</button>
          </div>
        </Sheet>
      )}
    </>
  )
}

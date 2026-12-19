import { dayOf, fmtWeekday } from '../../lib/dates'
import type { Note } from '../../lib/types'

export const newNote = (patch: Partial<Note> & { id: string }): Note => ({
  title: '', body: '', tags: [], pinned: false, archived: false, isSnippet: false, links: [], ...patch,
})

export const noteTitle = (n: Note) => n.title.trim() || n.body.replace(/^[#\-*>\s[\]x]+/i, '').split('\n')[0].trim() || 'Untitled'

/** Markdown marks removed, for card previews. */
export const plainText = (body: string) =>
  body.replace(/^\s*(#{1,6}\s+|>\s?|[-*]\s+(\[[ x]\]\s*)?|\[[ x]\]\s*)/gim, '').replace(/\*\*|`/g, '').replace(/\s+/g, ' ').trim()

export const journalTitle = (now: number) => `Journal – ${fmtWeekday(dayOf(now)).replace(',', '')}`

export const TEMPLATES: [string, string][] = [
  ['Blank', ''],
  ['Meeting', '## Agenda\n- \n\n## Notes\n\n## Actions\n- [ ] '],
  ['Idea', '## The idea\n\n## Why it matters\n\n## First step\n- [ ] '],
  ['Daily journal', '## Today I…\n\n## Grateful for…\n\n## Tomorrow\n'],
  ['Trip day log', '**Place:** \n\n**Highlights:** \n\n**Spent:** \n\n**Tip:** '],
  ['Call notes', '**With:** \n\n## Talked about\n- \n\n## Follow up\n- [ ] '],
]

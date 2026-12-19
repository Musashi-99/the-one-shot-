import { X } from 'lucide-react'
import { useState } from 'react'
import { newId } from '../../lib/ids'
import { PACK_CATEGORIES, PACK_TEMPLATES } from '../../lib/trips'
import type { Trip } from '../../lib/types'
import { save, useStore } from '../../db/store'
import { remove, toast } from '../../app/overlay'
import { Checkbox, Progress } from '../../app/ui'

export default function Packing({ trip }: { trip: Trip }) {
  const { data } = useStore()
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const items = data.packing.filter((p) => p.tripId === trip.id)
  const packed = items.filter((p) => p.packed).length
  const categories = [...new Set([...PACK_CATEGORIES, ...items.map((i) => i.category)])]

  const make = (category: string, text: string, i = 0) => ({ id: newId(), tripId: trip.id, category, text, packed: false, order: Date.now() + i })

  async function add(category: string) {
    const text = drafts[category]?.trim()
    if (!text) return
    if (await save('packing', make(category, text))) setDrafts({ ...drafts, [category]: '' })
  }
  async function template(name: string) {
    const have = new Set(items.map((i) => i.text.toLowerCase()))
    const fresh = PACK_TEMPLATES[name].filter(([, text]) => !have.has(text.toLowerCase()))
    if (fresh.length) await save('packing', ...fresh.map(([category, text], i) => make(category, text, i)))
    toast(fresh.length ? `Added ${fresh.length} items` : 'Everything is already on the list')
  }

  return (
    <>
      <p className="mb-1 text-sm font-medium">{packed} / {items.length} packed</p>
      <Progress value={packed} max={items.length} label="Packed" />
      <div className="mt-3 flex gap-2">
        <select className="field min-w-0 flex-1" aria-label="Add from template" value="" onChange={(e) => void template(e.target.value)}>
          <option value="">Add from template…</option>
          {Object.keys(PACK_TEMPLATES).map((t) => <option key={t}>{t}</option>)}
        </select>
        <button className="btn btn-secondary !text-sm" disabled={!packed} onClick={() => void save('packing', ...items.map((i) => ({ ...i, packed: false })))}>Uncheck all</button>
      </div>

      {categories.map((category) => {
        const list = items.filter((i) => i.category === category).sort((a, b) => Number(a.packed) - Number(b.packed) || a.order - b.order)
        return (
          <section key={category} className="mt-4">
            <h3 className="caps flex justify-between text-muted"><span>{category}</span><span>{list.filter((i) => i.packed).length}/{list.length}</span></h3>
            <ul>
              {list.map((item) => (
                <li key={item.id} className={`flex items-center gap-2 ${item.packed ? 'opacity-60' : ''}`}>
                  <Checkbox checked={item.packed} label={item.text} onChange={() => void save('packing', { ...item, packed: !item.packed })} />
                  <span className={`min-w-0 flex-1 break-words ${item.packed ? 'line-through' : ''}`}>{item.text}</span>
                  <button className="grid size-11 flex-none place-items-center text-muted" aria-label={`Delete ${item.text}`} onClick={() => void remove('packing', item.text, item)}>
                    <X size={16} aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
            <form onSubmit={(e) => { e.preventDefault(); void add(category) }}>
              <input className="field !min-h-11" aria-label={`Add item to ${category}`} placeholder="Add item" enterKeyHint="done" value={drafts[category] ?? ''} onChange={(e) => setDrafts({ ...drafts, [category]: e.target.value })} />
            </form>
          </section>
        )
      })}
    </>
  )
}

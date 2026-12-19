import { Landmark, Wallet } from 'lucide-react'
import type { App } from '../context'
import { MoneyForm } from '../components/forms'
import { Empty, PageHeader, RecordRow } from '../components/ui'
import { inr, sum, summarize } from '../lib/money'

export default function Money({ app }: { app: App }) {
  const funds = app.records.filter((r) => r.type === 'fund').sort((a, b) => b.ts - a.ts)
  const s = summarize(app.records, app.settings.period, app.now)
  return (
    <>
      <PageHeader app={app} title={['Money', 'I have']} />
      <section className="hero">
        <Landmark className="pointer-events-none absolute right-8 -bottom-6 size-28 text-white/10" strokeWidth={1.25} aria-hidden />
        <p className="caps">Total money</p>
        <p className="mt-1 text-[32px] font-extrabold break-all">{funds.length ? `${inr(sum(funds))} total` : 'not set'}</p>
        <p className="text-sm">{inr(s.leftOverall)} left overall</p>
      </section>

      <section className="card mt-4">
        <MoneyForm app={app} />
      </section>

      <h2 className="section-title mt-6 mb-2">History</h2>
      {funds.length ? (
        <ul className="space-y-2">{funds.map((r) => <RecordRow key={r.id} app={app} record={r} />)}</ul>
      ) : (
        <Empty icon={Wallet} title="No money added yet" hint="Add your starting money above." />
      )}
    </>
  )
}

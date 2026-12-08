import { Link } from 'react-router-dom'
import { ChevronLeft } from 'lucide-react'

export default function PageShell({ icon: Icon, title, intro, phase, willDo, needs }) {
  return (
    <section className="mx-auto max-w-3xl px-5 py-12 sm:py-16">
      <Link to="/" className="inline-flex items-center gap-1 text-sm font-medium text-ink/60 hover:text-ink">
        <ChevronLeft size={16} aria-hidden /> Back to dashboard
      </Link>

      <div className="mt-6 flex items-center gap-4">
        <span className="grid h-14 w-14 place-items-center rounded-2xl bg-signal-soft text-signal">
          <Icon size={28} aria-hidden />
        </span>
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
      </div>
      <p className="mt-4 max-w-xl text-ink/70">{intro}</p>

      <div className="mt-8 rounded-2xl bg-mist p-6">
        <p className="font-semibold">Not built yet. This feature arrives in {phase}.</p>
        <p className="mt-1 text-sm text-ink/65">No controls are shown here until they do real work.</p>
      </div>

      <h2 className="mt-10 font-display text-xl font-bold">What this page will do</h2>
      <ul className="mt-3 list-disc space-y-1.5 pl-5 text-ink/80">
        {willDo.map((t) => <li key={t}>{t}</li>)}
      </ul>

      <h2 className="mt-10 font-display text-xl font-bold">What it needs to run</h2>
      <ul className="mt-3 list-disc space-y-1.5 pl-5 text-ink/80">
        {needs.map((t) => <li key={t}>{t}</li>)}
      </ul>
    </section>
  )
}

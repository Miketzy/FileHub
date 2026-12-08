import { Link } from 'react-router-dom'
import { ArrowUpRight, Check } from 'lucide-react'

export default function FeatureCard({ to, icon: Icon, title, summary, points, cta, dark = false }) {
  const base = 'group flex h-full flex-col rounded-3xl p-7 transition-transform duration-200 hover:-translate-y-1 sm:p-8'
  const tone = dark
    ? 'bg-ink-2 text-white shadow-2xl shadow-ink/30 ring-1 ring-white/10'
    : 'bg-white text-ink ring-1 ring-line shadow-lg shadow-ink/5'

  return (
    <Link to={to} className={`${base} ${tone}`}>
      <div className="flex items-start justify-between">
        <span className={`grid h-12 w-12 place-items-center rounded-2xl ${dark ? 'bg-signal text-white' : 'bg-signal-soft text-signal'}`}>
          <Icon size={24} aria-hidden />
        </span>
        <ArrowUpRight size={22} className={`transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 ${dark ? 'text-white/60' : 'text-ink/40'}`} aria-hidden />
      </div>

      <h3 className="mt-6 font-display text-2xl font-bold tracking-tight">{title}</h3>
      <p className={`mt-2 text-[15px] leading-relaxed ${dark ? 'text-white/70' : 'text-ink/65'}`}>{summary}</p>

      <ul className="mt-6 space-y-2.5 text-sm">
        {points.map((p) => (
          <li key={p} className="flex items-start gap-2.5">
            <Check size={16} className={`mt-0.5 shrink-0 ${dark ? 'text-signal-soft' : 'text-signal'}`} aria-hidden />
            <span className={dark ? 'text-white/85' : 'text-ink/80'}>{p}</span>
          </li>
        ))}
      </ul>

      <span className={`mt-auto inline-flex w-fit items-center rounded-xl px-4 py-2.5 pt-2.5 text-sm font-semibold ${dark ? 'bg-white text-ink' : 'bg-ink text-white'}`}>
        {cta}
      </span>
    </Link>
  )
}

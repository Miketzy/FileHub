import { useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { Menu, X, FolderSync } from 'lucide-react'

export const NAV_ITEMS = [
  { to: '/converter', label: 'File converter' },
  { to: '/transfer', label: 'File transfer' },
  { to: '/photo-editor', label: '2×2 photo editor' },
   { to: '/background-remover', label: 'Background Remover' },
]

const linkClass = ({ isActive }) =>
  `rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
    isActive ? 'bg-white/10 text-white' : 'text-white/70 hover:text-white'
  }`

export default function Navbar() {
  const [open, setOpen] = useState(false)

  return (
    <header className="sticky top-0 z-40 bg-ink/95 backdrop-blur">
      <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5" aria-label="Main">
        <Link to="/" className="flex items-center gap-2 text-white" onClick={() => setOpen(false)}>
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-signal">
            <FolderSync size={18} aria-hidden />
          </span>
          <span className="font-display text-lg font-bold tracking-tight">FileHub</span>
        </Link>

        <div className="hidden items-center gap-1 md:flex">
          {NAV_ITEMS.map((i) => (
            <NavLink key={i.to} to={i.to} className={linkClass}>{i.label}</NavLink>
          ))}
        </div>

        <button
          type="button"
          className="grid h-10 w-10 place-items-center rounded-lg text-white md:hidden"
          aria-expanded={open}
          aria-controls="mobile-menu"
          aria-label={open ? 'Close menu' : 'Open menu'}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? <X size={22} /> : <Menu size={22} />}
        </button>
      </nav>

      {open && (
        <div id="mobile-menu" className="border-t border-white/10 px-5 pb-4 pt-2 md:hidden">
          <div className="flex flex-col gap-1">
            {NAV_ITEMS.map((i) => (
              <NavLink key={i.to} to={i.to} className={linkClass} onClick={() => setOpen(false)}>
                {i.label}
              </NavLink>
            ))}
          </div>
        </div>
      )}
    </header>
  )
}

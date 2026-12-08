import { Link } from 'react-router-dom'
import { NAV_ITEMS } from './Navbar.jsx'

export default function Footer() {
  return (
    <footer className="bg-ink text-white/70">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-10 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-display text-lg font-bold text-white">FileHub</p>
          <p className="mt-1 max-w-xs text-sm">Files stay between your devices. Nothing is stored on our servers for basic transfers.</p>
        </div>
        <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          {NAV_ITEMS.map((i) => (
            <li key={i.to}><Link className="hover:text-white" to={i.to}>{i.label}</Link></li>
          ))}
        </ul>
      </div>
      <p className="border-t border-white/10 px-5 py-4 text-center text-xs">© {new Date().getFullYear()} FileHub</p>
    </footer>
  )
}

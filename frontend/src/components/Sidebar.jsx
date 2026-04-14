import { NavLink, useLocation } from 'react-router-dom'
import {
  LayoutDashboard,
  CalendarDays,
  CheckSquare,
  BarChart3,
  Mic,
} from 'lucide-react'
import clsx from 'clsx'

const nav = [
  { to: '/', icon: LayoutDashboard, label: 'Overview' },
  { to: '/meetings', icon: CalendarDays, label: 'Meetings' },
  { to: '/action-items', icon: CheckSquare, label: 'Action Items' },
  { to: '/analytics', icon: BarChart3, label: 'Analytics' },
]

export default function Sidebar({ open, onClose }) {
  const location = useLocation()

  return (
    <aside
      className={clsx(
        'flex flex-col w-60 bg-white border-r border-slate-200 shrink-0',
        // Desktop: static in the layout flow
        'md:static md:min-h-screen md:translate-x-0',
        // Mobile: fixed slide-over
        'fixed inset-y-0 left-0 z-30 transition-transform duration-200 ease-in-out',
        open ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
      )}
    >
      {/* Logo */}
      <div className="flex items-center gap-3 px-5 h-16 border-b border-slate-100 shrink-0">
        <div className="w-8 h-8 bg-brand-600 rounded-lg flex items-center justify-center shrink-0">
          <Mic className="w-4 h-4 text-white" />
        </div>
        <div>
          <p className="text-sm font-bold text-slate-900 leading-none">MeetingMind</p>
          <p className="text-xs text-slate-400 mt-0.5">Team Dashboard</p>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 py-4 px-3 space-y-0.5">
        {nav.map(({ to, icon: Icon, label }) => {
          const isActive =
            to === '/'
              ? location.pathname === '/'
              : location.pathname.startsWith(to)
          return (
            <NavLink
              key={to}
              to={to}
              onClick={onClose}
              className={clsx(
                'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all',
                isActive
                  ? 'bg-brand-50 text-brand-700'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              )}
            >
              <Icon
                className={clsx('w-4 h-4 shrink-0', isActive ? 'text-brand-600' : 'text-slate-400')}
              />
              {label}
            </NavLink>
          )
        })}
      </nav>

      {/* Bot hint */}
      <div className="mx-3 mb-4 p-3 bg-brand-50 rounded-xl border border-brand-100">
        <p className="text-xs font-semibold text-brand-700 mb-1">Telegram Bot</p>
        <p className="text-xs text-brand-600 leading-relaxed">
          Send voice messages or transcripts to your bot to add meetings automatically.
        </p>
      </div>
    </aside>
  )
}

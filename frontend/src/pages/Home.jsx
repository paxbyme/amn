import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { format } from 'date-fns'
import {
  CalendarDays, CheckSquare, TrendingUp, Users,
  ArrowRight, Mic, FileText, Sparkles
} from 'lucide-react'
import MeetingCard from '../components/MeetingCard'
import ActionItemRow from '../components/ActionItemRow'
import EmptyState from '../components/EmptyState'
import { meetingsApi, actionItemsApi, analyticsApi } from '../lib/api'

function StatCard({ label, value, sub, icon: Icon, color = 'brand' }) {
  const colors = {
    brand: 'bg-brand-50 text-brand-600',
    amber: 'bg-amber-50 text-amber-600',
    emerald: 'bg-emerald-50 text-emerald-600',
    blue: 'bg-blue-50 text-blue-600',
  }
  return (
    <div className="card p-5">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">{label}</p>
          <p className="text-2xl font-bold text-slate-900 mt-1">{value}</p>
          {sub && <p className="text-xs text-slate-400 mt-0.5">{sub}</p>}
        </div>
        <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${colors[color]}`}>
          <Icon className="w-4 h-4" />
        </div>
      </div>
    </div>
  )
}

export default function Home() {
  const [meetings, setMeetings] = useState([])
  const [openItems, setOpenItems] = useState([])
  const [analytics, setAnalytics] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      meetingsApi.list({ limit: 6 }),
      actionItemsApi.listAll({ status: 'todo' }),
      analyticsApi.get(),
    ])
      .then(([m, ai, a]) => {
        setMeetings(m)
        setOpenItems(ai.slice(0, 8))
        setAnalytics(a)
      })
      .finally(() => setLoading(false))
  }, [])

  const isFirstTime = !loading && meetings.length === 0

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  if (isFirstTime) {
    return (
      <div className="max-w-2xl mx-auto px-6 py-16">
        {/* Welcome hero */}
        <div className="text-center mb-12">
          <div className="w-16 h-16 bg-brand-600 rounded-2xl flex items-center justify-center mx-auto mb-5">
            <Sparkles className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-3xl font-bold text-slate-900 mb-3">Welcome to MeetingMind</h1>
          <p className="text-slate-500 text-base leading-relaxed max-w-md mx-auto">
            Turn your meeting recordings into structured, actionable notes — automatically.
            Your whole team stays on top of decisions and follow-ups.
          </p>
        </div>

        {/* Steps */}
        <div className="space-y-3 mb-10">
          {[
            {
              step: '1',
              icon: Mic,
              title: 'Send a recording to the bot',
              desc: 'Voice message or audio file — your Telegram bot handles transcription automatically.',
              color: 'bg-brand-50 text-brand-600',
            },
            {
              step: '2',
              icon: Sparkles,
              title: 'AI extracts the key points',
              desc: 'Summary, decisions, action items, and topics — structured and ready in seconds.',
              color: 'bg-amber-50 text-amber-600',
            },
            {
              step: '3',
              icon: CheckSquare,
              title: 'Track everything here',
              desc: 'Your team sees all meetings, open tasks, and who owns what — in one place.',
              color: 'bg-emerald-50 text-emerald-600',
            },
          ].map(({ step, icon: Icon, title, desc, color }) => (
            <div key={step} className="card flex items-start gap-4 p-5">
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${color}`}>
                <Icon className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-800">{title}</p>
                <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{desc}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Or: add manually */}
        <div className="text-center">
          <p className="text-sm text-slate-400 mb-3">Or, add a meeting manually</p>
          <Link to="/meetings" className="btn-primary">
            <CalendarDays className="w-4 h-4" />
            Go to Meetings
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="px-6 py-8 max-w-6xl mx-auto">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="page-title">Overview</h1>
          <p className="text-sm text-slate-400 mt-0.5">
            {format(new Date(), "EEEE, MMMM d")}
          </p>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <StatCard
          label="Total Meetings"
          value={analytics?.total_meetings ?? 0}
          icon={CalendarDays}
          color="brand"
        />
        <StatCard
          label="Open Tasks"
          value={analytics?.open_action_items ?? 0}
          sub="need attention"
          icon={CheckSquare}
          color="amber"
        />
        <StatCard
          label="Completed"
          value={analytics?.done_action_items ?? 0}
          sub="action items done"
          icon={TrendingUp}
          color="emerald"
        />
        <StatCard
          label="Completion Rate"
          value={`${analytics?.completion_rate ?? 0}%`}
          sub="of all tasks"
          icon={Users}
          color="blue"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* Recent meetings */}
        <div className="lg:col-span-3">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-slate-700">Recent Meetings</h2>
            <Link to="/meetings" className="btn-ghost text-xs gap-1">
              View all <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
          <div className="space-y-3">
            {meetings.slice(0, 5).map((m) => (
              <MeetingCard key={m.id} meeting={m} />
            ))}
          </div>
        </div>

        {/* Open action items */}
        <div className="lg:col-span-2">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-slate-700">Open Tasks</h2>
            <Link to="/action-items" className="btn-ghost text-xs gap-1">
              All tasks <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
          {openItems.length === 0 ? (
            <div className="card p-6 text-center">
              <CheckSquare className="w-8 h-8 text-emerald-400 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-700">All caught up!</p>
              <p className="text-xs text-slate-400 mt-0.5">No open tasks right now.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {openItems.map((item) => (
                <ActionItemRow
                  key={item.id}
                  item={item}
                  showMeeting
                  onUpdate={(updated) =>
                    setOpenItems((prev) => prev.map((i) => (i.id === updated.id ? updated : i)))
                  }
                  onDelete={(id) => setOpenItems((prev) => prev.filter((i) => i.id !== id))}
                />
              ))}
              {openItems.length === 8 && (
                <Link to="/action-items" className="block text-xs text-brand-500 hover:text-brand-700 text-center py-2">
                  View all open tasks →
                </Link>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

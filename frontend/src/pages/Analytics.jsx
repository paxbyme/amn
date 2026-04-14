import { useEffect, useState } from 'react'
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend
} from 'recharts'
import { TrendingUp, CheckSquare, CalendarDays, Users, BarChart3 } from 'lucide-react'
import { format, parseISO } from 'date-fns'
import { analyticsApi } from '../lib/api'
import clsx from 'clsx'

const PIE_COLORS = ['#10b981', '#3b82f6', '#f59e0b', '#ef4444']
const BAR_COLOR = '#6366f1'

function StatPill({ label, value, color = 'slate' }) {
  const colors = {
    emerald: 'bg-emerald-50 text-emerald-700',
    blue: 'bg-blue-50 text-blue-700',
    amber: 'bg-amber-50 text-amber-700',
    rose: 'bg-rose-50 text-rose-700',
    brand: 'bg-brand-50 text-brand-700',
    slate: 'bg-slate-100 text-slate-700',
  }
  return (
    <div className={clsx('flex flex-col items-center px-5 py-4 rounded-xl', colors[color])}>
      <p className="text-2xl font-bold leading-none">{value}</p>
      <p className="text-xs font-medium mt-1.5 opacity-80">{label}</p>
    </div>
  )
}

const CustomTooltip = ({ active, payload, label }) => {
  if (active && payload?.length) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg shadow-lg px-3 py-2">
        <p className="text-xs font-semibold text-slate-700">{label}</p>
        <p className="text-sm font-bold text-brand-600">{payload[0].value}</p>
      </div>
    )
  }
  return null
}

export default function Analytics() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    analyticsApi.get().then(setData).finally(() => setLoading(false))
  }, [])

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  if (!data || data.total_meetings === 0) {
    return (
      <div className="px-6 py-16 max-w-4xl mx-auto text-center">
        <BarChart3 className="w-12 h-12 text-slate-300 mx-auto mb-4" />
        <h2 className="text-lg font-semibold text-slate-800 mb-2">No data yet</h2>
        <p className="text-sm text-slate-400">Analytics will populate once you have meetings.</p>
      </div>
    )
  }

  const pieData = [
    { name: 'Done', value: data.done_action_items },
    { name: 'In Progress', value: data.total_action_items - data.done_action_items - (data.open_action_items - (data.total_action_items - data.done_action_items) + data.done_action_items > 0 ? 0 : 0) },
    { name: 'To Do', value: Math.max(0, data.open_action_items - (data.total_action_items - data.done_action_items - data.open_action_items)) },
  ].filter((d) => d.value > 0)

  // Simplified pie: done vs open
  const simplePie = [
    { name: 'Completed', value: data.done_action_items },
    { name: 'Open', value: data.open_action_items },
  ].filter((d) => d.value > 0)

  const barData = data.meetings_by_month.map((d) => ({
    month: format(parseISO(d.month + '-01'), 'MMM yy'),
    meetings: d.count,
  }))

  const topicData = data.top_topics.slice(0, 8).map((d) => ({
    topic: d.topic.length > 20 ? d.topic.slice(0, 20) + '…' : d.topic,
    count: d.count,
  }))

  const workloadData = data.assignee_workload.slice(0, 8)

  return (
    <div className="px-6 py-8 max-w-5xl mx-auto">
      <div className="mb-8">
        <h1 className="page-title">Analytics</h1>
        <p className="text-sm text-slate-400 mt-0.5">Meeting trends and team performance at a glance</p>
      </div>

      {/* Top stats */}
      <div className="flex flex-wrap gap-3 mb-8">
        <StatPill label="Total Meetings" value={data.total_meetings} color="brand" />
        <StatPill label="Total Tasks" value={data.total_action_items} color="slate" />
        <StatPill label="Open Tasks" value={data.open_action_items} color="amber" />
        <StatPill label="Completed" value={data.done_action_items} color="emerald" />
        <StatPill label="Completion Rate" value={`${data.completion_rate}%`} color="blue" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mb-5">
        {/* Meetings per month */}
        <div className="card p-5">
          <h2 className="text-sm font-semibold text-slate-700 mb-4 flex items-center gap-2">
            <CalendarDays className="w-4 h-4 text-brand-500" />
            Meetings per Month
          </h2>
          {barData.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-8">Not enough data yet</p>
          ) : (
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={barData} barSize={32}>
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip content={<CustomTooltip />} />
                <Bar dataKey="meetings" fill={BAR_COLOR} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Task completion pie */}
        <div className="card p-5">
          <h2 className="text-sm font-semibold text-slate-700 mb-4 flex items-center gap-2">
            <CheckSquare className="w-4 h-4 text-emerald-500" />
            Task Completion
          </h2>
          {simplePie.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-8">No tasks yet</p>
          ) : (
            <div className="flex items-center gap-6">
              <ResponsiveContainer width="100%" height={180}>
                <PieChart>
                  <Pie
                    data={simplePie}
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={80}
                    dataKey="value"
                    strokeWidth={2}
                    stroke="#f8fafc"
                  >
                    {simplePie.map((_, i) => (
                      <Cell key={i} fill={i === 0 ? '#10b981' : '#f59e0b'} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v, name) => [`${v} items`, name]} />
                  <Legend
                    formatter={(value) => <span className="text-xs text-slate-600">{value}</span>}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="shrink-0 text-center">
                <p className="text-3xl font-bold text-emerald-600">{data.completion_rate}%</p>
                <p className="text-xs text-slate-400 mt-1">completion</p>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Top topics */}
        <div className="card p-5">
          <h2 className="text-sm font-semibold text-slate-700 mb-4 flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-amber-500" />
            Most Discussed Topics
          </h2>
          {topicData.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-8">No topics yet</p>
          ) : (
            <div className="space-y-2">
              {topicData.map((t, i) => {
                const max = topicData[0].count
                const pct = Math.round((t.count / max) * 100)
                return (
                  <div key={i} className="flex items-center gap-3">
                    <span className="text-xs text-slate-500 w-28 shrink-0 truncate">{t.topic}</span>
                    <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-2 bg-amber-400 rounded-full transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="text-xs font-medium text-slate-500 w-6 text-right">{t.count}</span>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Team workload */}
        <div className="card p-5">
          <h2 className="text-sm font-semibold text-slate-700 mb-4 flex items-center gap-2">
            <Users className="w-4 h-4 text-blue-500" />
            Team Workload
          </h2>
          {workloadData.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-8">No assignees yet</p>
          ) : (
            <div className="space-y-3">
              {workloadData.map((person, i) => {
                const donePct = person.total > 0 ? Math.round((person.done / person.total) * 100) : 0
                return (
                  <div key={i}>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-medium text-slate-700 truncate max-w-[140px]">{person.name}</span>
                      <div className="flex items-center gap-2 text-xs text-slate-400">
                        <span className="text-emerald-600 font-medium">{person.done} done</span>
                        <span>·</span>
                        <span className="text-amber-600 font-medium">{person.open} open</span>
                      </div>
                    </div>
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-2 bg-blue-400 rounded-full transition-all"
                        style={{ width: `${donePct}%` }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

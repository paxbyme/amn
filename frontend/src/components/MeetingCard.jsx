import { Link } from 'react-router-dom'
import { format, isToday, isYesterday, isThisWeek } from 'date-fns'
import { CheckSquare, ChevronRight, Mic, FileText } from 'lucide-react'
import clsx from 'clsx'

function formatDate(dateStr) {
  const d = new Date(dateStr)
  if (isToday(d)) return 'Today'
  if (isYesterday(d)) return 'Yesterday'
  if (isThisWeek(d)) return format(d, 'EEEE')
  return format(d, 'MMM d, yyyy')
}

export default function MeetingCard({ meeting }) {
  const {
    id, title, date, summary, topics = [], source,
    open_action_items = 0, total_action_items = 0, decisions_count = 0,
  } = meeting

  return (
    <Link
      to={`/meetings/${id}`}
      className="card flex flex-col p-5 hover:shadow-card-hover transition-all group"
    >
      {/* Header row */}
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div
            className={clsx(
              'w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5',
              source === 'audio' ? 'bg-brand-50' : 'bg-amber-50'
            )}
          >
            {source === 'audio' ? (
              <Mic className="w-3.5 h-3.5 text-brand-600" />
            ) : (
              <FileText className="w-3.5 h-3.5 text-amber-600" />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900 truncate leading-snug">
              {title || 'Untitled Meeting'}
            </p>
            <p className="text-xs text-slate-400 mt-0.5">{formatDate(date)}</p>
          </div>
        </div>
        <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-slate-400 transition-colors shrink-0 mt-1" />
      </div>

      {/* Summary */}
      {summary && (
        <p className="text-xs text-slate-500 leading-relaxed line-clamp-2 mb-3">
          {summary}
        </p>
      )}

      {/* Topics */}
      {topics.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-3">
          {topics.slice(0, 4).map((t) => (
            <span key={t} className="text-xs px-2 py-0.5 bg-slate-100 text-slate-500 rounded-full">
              {t}
            </span>
          ))}
          {topics.length > 4 && (
            <span className="text-xs px-2 py-0.5 text-slate-400">+{topics.length - 4}</span>
          )}
        </div>
      )}

      {/* Stats row */}
      <div className="flex items-center gap-4 mt-auto pt-2 border-t border-slate-100">
        <div className="flex items-center gap-1.5">
          <CheckSquare className="w-3.5 h-3.5 text-slate-400" />
          <span className="text-xs text-slate-500">
            <span className={clsx('font-medium', open_action_items > 0 ? 'text-amber-600' : 'text-slate-600')}>
              {open_action_items}
            </span>
            {' / '}{total_action_items} open
          </span>
        </div>
        {decisions_count > 0 && (
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-slate-500">
              <span className="font-medium text-slate-600">{decisions_count}</span> decisions
            </span>
          </div>
        )}
      </div>
    </Link>
  )
}

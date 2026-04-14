import { useEffect, useState, useCallback } from 'react'
import { Search, SlidersHorizontal, Plus, CalendarDays, Grid3X3, List } from 'lucide-react'
import { format } from 'date-fns'
import MeetingCard from '../components/MeetingCard'
import EmptyState from '../components/EmptyState'
import { meetingsApi } from '../lib/api'
import clsx from 'clsx'

export default function Meetings() {
  const [meetings, setMeetings] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [viewMode, setViewMode] = useState('grid') // grid | list
  const [showFilters, setShowFilters] = useState(false)
  const [debouncedSearch, setDebouncedSearch] = useState('')

  // Debounce search
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 350)
    return () => clearTimeout(t)
  }, [search])

  const fetchMeetings = useCallback(() => {
    setLoading(true)
    meetingsApi
      .list({
        search: debouncedSearch || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        limit: 100,
      })
      .then(setMeetings)
      .finally(() => setLoading(false))
  }, [debouncedSearch, dateFrom, dateTo])

  useEffect(() => {
    fetchMeetings()
  }, [fetchMeetings])

  const clearFilters = () => {
    setSearch('')
    setDateFrom('')
    setDateTo('')
  }

  const hasFilters = search || dateFrom || dateTo

  return (
    <div className="px-6 py-8 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="page-title">Meetings</h1>
          <p className="text-sm text-slate-400 mt-0.5">
            {loading ? '…' : `${meetings.length} meeting${meetings.length !== 1 ? 's' : ''}`}
          </p>
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-3 mb-6">
        {/* Search */}
        <div className="relative flex-1 min-w-56">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            className="input pl-9 pr-4"
            placeholder="Search meetings, summaries, transcripts…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {/* Filter toggle */}
        <button
          onClick={() => setShowFilters((v) => !v)}
          className={clsx(
            'btn-secondary gap-2',
            showFilters && 'bg-brand-50 border-brand-200 text-brand-700'
          )}
        >
          <SlidersHorizontal className="w-4 h-4" />
          Filters
          {hasFilters && (
            <span className="w-1.5 h-1.5 bg-brand-500 rounded-full" />
          )}
        </button>

        {/* View toggle */}
        <div className="flex border border-slate-200 rounded-lg overflow-hidden">
          <button
            onClick={() => setViewMode('grid')}
            className={clsx('px-2.5 py-1.5', viewMode === 'grid' ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-50')}
          >
            <Grid3X3 className="w-4 h-4" />
          </button>
          <button
            onClick={() => setViewMode('list')}
            className={clsx('px-2.5 py-1.5', viewMode === 'list' ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-50')}
          >
            <List className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Filters panel */}
      {showFilters && (
        <div className="card p-4 mb-6 flex flex-wrap items-end gap-4">
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-slate-600">From</label>
            <input
              type="date"
              className="input w-40"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-slate-600">To</label>
            <input
              type="date"
              className="input w-40"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
            />
          </div>
          {hasFilters && (
            <button onClick={clearFilters} className="btn-ghost text-rose-500 hover:text-rose-700 hover:bg-rose-50">
              Clear filters
            </button>
          )}
        </div>
      )}

      {/* Content */}
      {loading ? (
        <div className="flex justify-center py-16">
          <div className="w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : meetings.length === 0 ? (
        <EmptyState
          icon={<CalendarDays className="w-7 h-7 text-slate-400" />}
          title={hasFilters ? 'No meetings match your filters' : 'No meetings yet'}
          description={
            hasFilters
              ? 'Try adjusting your search or date range.'
              : 'Send a voice message or transcript to your Telegram bot to get started.'
          }
          action={
            hasFilters ? (
              <button onClick={clearFilters} className="btn-secondary">
                Clear filters
              </button>
            ) : null
          }
        />
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {meetings.map((m) => (
            <MeetingCard key={m.id} meeting={m} />
          ))}
        </div>
      ) : (
        <div className="space-y-2">
          {meetings.map((m) => (
            <ListRow key={m.id} meeting={m} />
          ))}
        </div>
      )}
    </div>
  )
}

function ListRow({ meeting }) {
  const { id, title, date, summary, open_action_items, total_action_items, decisions_count, source, topics } = meeting
  return (
    <a
      href={`/meetings/${id}`}
      className="card flex items-start gap-4 p-4 hover:shadow-card-hover transition-all"
    >
      <div className="text-center w-12 shrink-0">
        <p className="text-xs font-semibold text-brand-600 uppercase">{format(new Date(date), 'MMM')}</p>
        <p className="text-lg font-bold text-slate-800 leading-none">{format(new Date(date), 'd')}</p>
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-slate-900">{title || 'Untitled Meeting'}</p>
        {summary && <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">{summary}</p>}
        {topics?.length > 0 && (
          <div className="flex gap-1.5 mt-1.5 flex-wrap">
            {topics.slice(0, 3).map((t) => (
              <span key={t} className="text-xs px-1.5 py-0.5 bg-slate-100 text-slate-500 rounded">{t}</span>
            ))}
          </div>
        )}
      </div>
      <div className="shrink-0 text-right">
        <p className="text-xs text-slate-500">
          <span className="font-semibold text-amber-600">{open_action_items}</span>/{total_action_items} open
        </p>
        {decisions_count > 0 && (
          <p className="text-xs text-slate-400 mt-0.5">{decisions_count} decisions</p>
        )}
      </div>
    </a>
  )
}

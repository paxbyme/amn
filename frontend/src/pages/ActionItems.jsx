import { useEffect, useState } from 'react'
import { CheckSquare, User, Filter, Copy, Check as CheckIcon, BarChart3 } from 'lucide-react'
import clsx from 'clsx'
import ActionItemRow from '../components/ActionItemRow'
import EmptyState from '../components/EmptyState'
import { actionItemsApi, digestApi, meetingsApi } from '../lib/api'

const STATUS_FILTERS = [
  { value: '', label: 'All' },
  { value: 'todo', label: 'To Do' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'blocked', label: 'Blocked' },
  { value: 'done', label: 'Done' },
]

const GROUP_MODES = [
  { value: 'none', label: 'All Items' },
  { value: 'assignee', label: 'By Assignee' },
  { value: 'status', label: 'By Status' },
]

export default function ActionItems() {
  const [items, setItems] = useState([])
  const [meetings, setMeetings] = useState({}) // id → meeting
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState('')
  const [groupMode, setGroupMode] = useState('assignee')
  const [digest, setDigest] = useState(null)
  const [digestLoading, setDigestLoading] = useState(false)
  const [digestError, setDigestError] = useState(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    Promise.all([actionItemsApi.listAll({ status: statusFilter || undefined }), meetingsApi.list({ limit: 200 })])
      .then(([ai, ms]) => {
        setItems(ai)
        const map = {}
        ms.forEach((m) => (map[m.id] = m))
        setMeetings(map)
      })
      .finally(() => setLoading(false))
  }, [statusFilter])

  // Enrich items with meeting title
  const enriched = items.map((item) => ({
    ...item,
    meeting_title: meetings[item.meeting_id]?.title || 'Unknown meeting',
  }))

  function group(items) {
    if (groupMode === 'none') return { 'All Items': items }
    if (groupMode === 'assignee') {
      const g = {}
      items.forEach((item) => {
        const key = item.assignee || 'Unassigned'
        if (!g[key]) g[key] = []
        g[key].push(item)
      })
      return g
    }
    if (groupMode === 'status') {
      const order = ['todo', 'in_progress', 'blocked', 'done']
      const g = {}
      order.forEach((s) => {
        const f = items.filter((i) => i.status === s)
        if (f.length > 0) g[s] = f
      })
      return g
    }
    return { All: items }
  }

  const grouped = group(enriched)
  const totalOpen = items.filter((i) => i.status !== 'done').length

  async function generateDigest() {
    setDigestLoading(true)
    setDigestError(null)
    try {
      const data = await digestApi.get()
      setDigest(data)
    } catch (e) {
      setDigestError(e.message)
    } finally {
      setDigestLoading(false)
    }
  }

  function formatDigestText(digestData) {
    if (!digestData) return ''
    const lines = ['📊 WEEKLY DIGEST — Open Action Items', '═══════════════════════════════════', '']
    const total = Object.values(digestData).reduce((sum, items) => sum + items.length, 0)
    lines.push(`${total} open action items\n`)
    for (const [person, personItems] of Object.entries(digestData)) {
      lines.push(`👤 ${person} (${personItems.length} items)`)
      personItems.forEach((item) => {
        const status = { in_progress: '🔄', blocked: '🚫', todo: '⬜' }[item.status] || '⬜'
        const due = item.due_date ? ` (${item.due_date})` : ''
        lines.push(`  ${status} ${item.description}${due}`)
        lines.push(`     From: ${item.meeting_title} · ${item.meeting_date}`)
      })
      lines.push('')
    }
    return lines.join('\n')
  }

  async function copyDigest() {
    if (!digest) return
    await navigator.clipboard.writeText(formatDigestText(digest))
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const statusLabel = { todo: 'To Do', in_progress: 'In Progress', blocked: 'Blocked', done: 'Done' }

  return (
    <div className="px-6 py-8 max-w-4xl mx-auto">
      <div className="flex items-start justify-between gap-4 mb-6">
        <div>
          <h1 className="page-title">Action Items</h1>
          <p className="text-sm text-slate-400 mt-0.5">
            {loading ? '…' : `${totalOpen} open · ${items.length} total`}
          </p>
        </div>
        {/* Weekly Digest button */}
        <div className="flex flex-col items-end gap-1 shrink-0">
          <button
            onClick={generateDigest}
            disabled={digestLoading}
            className="btn-secondary"
          >
            {digestLoading ? (
              <div className="w-4 h-4 border-2 border-slate-400 border-t-transparent rounded-full animate-spin" />
            ) : (
              <CheckSquare className="w-4 h-4" />
            )}
            Weekly Digest
          </button>
          {digestError && (
            <p className="text-xs text-rose-500">{digestError}</p>
          )}
        </div>
      </div>

      {/* Digest panel */}
      {digest && (
        <div className="card p-5 mb-6 bg-amber-50 border-amber-100">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-amber-800 flex items-center gap-1.5">
              <BarChart3 className="w-3.5 h-3.5" /> Weekly Digest
            </h2>
            <div className="flex gap-2">
              <button onClick={copyDigest} className="btn-ghost text-xs text-amber-700 hover:bg-amber-100">
                {copied ? <><CheckIcon className="w-3 h-3 text-emerald-600" /> Copied!</> : <><Copy className="w-3 h-3" /> Copy</>}
              </button>
              <button onClick={() => setDigest(null)} className="btn-ghost text-xs text-amber-700 hover:bg-amber-100">✕ Close</button>
            </div>
          </div>
          {Object.entries(digest).length === 0 ? (
            <p className="text-sm text-amber-700">No open action items. All done! ✅</p>
          ) : (
            <div className="space-y-4">
              {Object.entries(digest).map(([person, personItems]) => (
                <div key={person}>
                  <p className="text-xs font-semibold text-amber-800 mb-1.5 flex items-center gap-1.5">
                    <User className="w-3 h-3" /> {person}
                    <span className="font-normal text-amber-600">({personItems.length} items)</span>
                  </p>
                  <ul className="space-y-1 pl-4">
                    {personItems.map((item) => (
                      <li key={item.id} className="text-xs text-amber-900">
                        <span className="font-medium">{item.description}</span>
                        <span className="text-amber-600 ml-1">— {item.meeting_title}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-3 mb-5">
        {/* Status filter */}
        <div className="flex bg-white border border-slate-200 rounded-lg overflow-hidden">
          {STATUS_FILTERS.map(({ value, label }) => (
            <button
              key={value}
              onClick={() => setStatusFilter(value)}
              className={clsx(
                'px-3 py-1.5 text-xs font-medium transition-colors',
                statusFilter === value
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-500 hover:bg-slate-50'
              )}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Group by */}
        <div className="flex items-center gap-2">
          <Filter className="w-3.5 h-3.5 text-slate-400" />
          <span className="text-xs text-slate-500">Group:</span>
          <select
            value={groupMode}
            onChange={(e) => setGroupMode(e.target.value)}
            className="text-xs border border-slate-200 rounded-lg px-2 py-1.5 bg-white focus:outline-none focus:ring-2 focus:ring-brand-500"
          >
            {GROUP_MODES.map(({ value, label }) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="flex justify-center py-16">
          <div className="w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<CheckSquare className="w-7 h-7 text-slate-400" />}
          title={statusFilter ? `No ${statusLabel[statusFilter] || statusFilter} items` : 'No action items yet'}
          description={statusFilter ? 'Try changing the filter above.' : 'Action items from your meetings will appear here.'}
        />
      ) : (
        <div className="space-y-6">
          {Object.entries(grouped).map(([groupKey, groupItems]) => (
            <div key={groupKey}>
              <div className="flex items-center gap-2 mb-2">
                {groupMode === 'assignee' && <User className="w-3.5 h-3.5 text-slate-400" />}
                <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                  {groupMode === 'status' ? (statusLabel[groupKey] || groupKey) : groupKey}
                </h3>
                <span className="text-xs text-slate-400">({groupItems.length})</span>
              </div>
              <div className="space-y-2">
                {groupItems.map((item) => (
                  <ActionItemRow
                    key={item.id}
                    item={item}
                    showMeeting
                    onUpdate={(updated) => setItems((prev) => prev.map((i) => (i.id === updated.id ? updated : i)))}
                    onDelete={(deletedId) => setItems((prev) => prev.filter((i) => i.id !== deletedId))}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

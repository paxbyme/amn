import { useState } from 'react'
import { Link } from 'react-router-dom'
import { format } from 'date-fns'
import { Calendar, ExternalLink, Trash2, User } from 'lucide-react'
import clsx from 'clsx'
import StatusBadge from './StatusBadge'
import { actionItemsApi } from '../lib/api'

const STATUS_CYCLE = ['todo', 'in_progress', 'done', 'blocked']

export default function ActionItemRow({ item, showMeeting = false, onUpdate, onDelete }) {
  const [loading, setLoading] = useState(false)
  const [optimistic, setOptimistic] = useState(null)
  const [deleteConfirm, setDeleteConfirm] = useState(false)
  const [deleteError, setDeleteError] = useState(null)

  const current = optimistic ?? item

  async function cycleStatus() {
    const idx = STATUS_CYCLE.indexOf(current.status)
    const next = STATUS_CYCLE[(idx + 1) % STATUS_CYCLE.length]
    setOptimistic({ ...current, status: next })
    setLoading(true)
    try {
      const updated = await actionItemsApi.update(item.id, { status: next })
      setOptimistic(null)
      onUpdate?.(updated)
    } catch {
      setOptimistic(null)
    } finally {
      setLoading(false)
    }
  }

  async function confirmDelete() {
    setDeleteError(null)
    try {
      await actionItemsApi.delete(item.id)
      onDelete?.(item.id)
    } catch (e) {
      setDeleteError(e.message)
      setDeleteConfirm(false)
    }
  }

  return (
    <div
      className={clsx(
        'flex items-start gap-3 p-3.5 rounded-lg border transition-colors group',
        current.status === 'done'
          ? 'bg-slate-50 border-slate-100'
          : 'bg-white border-slate-200 hover:border-slate-300'
      )}
    >
      {/* Status toggle */}
      <button
        onClick={cycleStatus}
        disabled={loading}
        aria-label="Change status"
        title="Click to change status"
        className="mt-0.5 shrink-0 cursor-pointer focus:outline-none focus:ring-2 focus:ring-brand-500 rounded"
      >
        <StatusBadge status={current.status} size="xs" />
      </button>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <p
          className={clsx(
            'text-sm leading-snug',
            current.status === 'done' ? 'line-through text-slate-400' : 'text-slate-800'
          )}
        >
          {current.description}
        </p>

        <div className="flex flex-wrap items-center gap-3 mt-1.5">
          {current.assignee && (
            <span className="flex items-center gap-1 text-xs text-slate-500">
              <User className="w-3 h-3" />
              {current.assignee}
            </span>
          )}
          {current.due_date && (
            <span className="flex items-center gap-1 text-xs text-slate-400">
              <Calendar className="w-3 h-3" />
              {current.due_date}
            </span>
          )}
          {showMeeting && item.meeting_id && (
            <Link
              to={`/meetings/${item.meeting_id}`}
              className="flex items-center gap-1 text-xs text-brand-500 hover:text-brand-700"
              onClick={(e) => e.stopPropagation()}
            >
              <ExternalLink className="w-3 h-3" />
              {item.meeting_title || 'View meeting'}
            </Link>
          )}
        </div>

        {deleteError && (
          <p className="text-xs text-rose-500 mt-1">{deleteError}</p>
        )}

        {deleteConfirm && (
          <div className="flex items-center gap-2 mt-2">
            <span className="text-xs text-slate-500">Delete this item?</span>
            <button
              onClick={confirmDelete}
              className="text-xs px-2 py-0.5 bg-rose-50 text-rose-600 hover:bg-rose-100 rounded font-medium transition-colors cursor-pointer"
            >
              Delete
            </button>
            <button
              onClick={() => setDeleteConfirm(false)}
              className="text-xs px-2 py-0.5 bg-slate-100 text-slate-500 hover:bg-slate-200 rounded transition-colors cursor-pointer"
            >
              Cancel
            </button>
          </div>
        )}
      </div>

      {/* Delete */}
      {!deleteConfirm && (
        <button
          onClick={() => setDeleteConfirm(true)}
          aria-label="Delete action item"
          className="shrink-0 opacity-40 group-hover:opacity-100 focus:opacity-100 transition-opacity p-1 text-slate-300 hover:text-rose-500 rounded cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  )
}

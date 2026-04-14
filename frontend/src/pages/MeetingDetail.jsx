import { useEffect, useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { format } from 'date-fns'
import {
  ArrowLeft, Pencil, Check, X, Trash2, Plus, ChevronDown,
  ChevronRight, Mic, FileText, Calendar, User
} from 'lucide-react'
import clsx from 'clsx'
import StatusBadge from '../components/StatusBadge'
import ActionItemRow from '../components/ActionItemRow'
import { meetingsApi, actionItemsApi } from '../lib/api'

function EditableText({ value, onSave, multiline = false, className = '' }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(value)

  function commit() {
    onSave(draft)
    setEditing(false)
  }

  if (!editing) {
    return (
      <div
        className={clsx('group relative cursor-text', className)}
        onClick={() => { setDraft(value); setEditing(true) }}
      >
        <span>{value || <span className="text-slate-400 italic">Click to edit…</span>}</span>
        <Pencil className="absolute -right-5 top-0.5 w-3 h-3 text-slate-300 opacity-0 group-hover:opacity-100 transition-opacity" />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-2">
      {multiline ? (
        <textarea
          autoFocus
          className="input text-sm"
          rows={4}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
      ) : (
        <input autoFocus className="input text-sm" value={draft} onChange={(e) => setDraft(e.target.value)} />
      )}
      <div className="flex gap-2">
        <button onClick={commit} className="btn-primary py-1 px-3 text-xs">
          <Check className="w-3 h-3" /> Save
        </button>
        <button onClick={() => setEditing(false)} className="btn-secondary py-1 px-3 text-xs">
          <X className="w-3 h-3" /> Cancel
        </button>
      </div>
    </div>
  )
}

function Section({ title, defaultOpen = true, children }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className="card overflow-hidden">
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between px-5 py-4 hover:bg-slate-50 transition-colors"
      >
        <span className="text-sm font-semibold text-slate-800">{title}</span>
        {open ? <ChevronDown className="w-4 h-4 text-slate-400" /> : <ChevronRight className="w-4 h-4 text-slate-400" />}
      </button>
      {open && <div className="px-5 pb-5">{children}</div>}
    </div>
  )
}

function AddActionItemForm({ meetingId, onAdd }) {
  const [show, setShow] = useState(false)
  const [desc, setDesc] = useState('')
  const [assignee, setAssignee] = useState('')
  const [due, setDue] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  async function handleSubmit(e) {
    e.preventDefault()
    if (!desc.trim()) return
    setSaving(true)
    setError(null)
    try {
      const item = await actionItemsApi.create(meetingId, {
        description: desc.trim(),
        assignee: assignee.trim() || null,
        due_date: due.trim() || null,
      })
      onAdd(item)
      setDesc(''); setAssignee(''); setDue('')
      setShow(false)
    } catch (e) {
      setError(e.message)
    } finally {
      setSaving(false)
    }
  }

  if (!show) {
    return (
      <button onClick={() => setShow(true)} className="btn-ghost text-xs gap-1 text-brand-600 hover:bg-brand-50">
        <Plus className="w-3 h-3" /> Add action item
      </button>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="mt-3 p-3 bg-slate-50 rounded-lg space-y-2">
      <input
        autoFocus
        className="input text-sm"
        placeholder="What needs to be done?"
        value={desc}
        onChange={(e) => setDesc(e.target.value)}
        required
      />
      <div className="flex gap-2">
        <input className="input text-sm flex-1" placeholder="Assignee (optional)" value={assignee} onChange={(e) => setAssignee(e.target.value)} />
        <input className="input text-sm flex-1" placeholder="Due date (optional)" value={due} onChange={(e) => setDue(e.target.value)} />
      </div>
      {error && <p className="text-xs text-rose-500">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={saving} className="btn-primary py-1.5 px-3 text-xs">
          {saving ? 'Adding…' : 'Add'}
        </button>
        <button type="button" onClick={() => { setShow(false); setError(null) }} className="btn-secondary py-1.5 px-3 text-xs">Cancel</button>
      </div>
    </form>
  )
}

export default function MeetingDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [meeting, setMeeting] = useState(null)
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [deleting, setDeleting] = useState(false)
  const [deleteConfirm, setDeleteConfirm] = useState(false)
  const [deleteError, setDeleteError] = useState(null)
  const [addingDecision, setAddingDecision] = useState(false)
  const [newDecision, setNewDecision] = useState('')
  const [transcriptOpen, setTranscriptOpen] = useState(false)

  useEffect(() => {
    meetingsApi.get(id).then((m) => {
      setMeeting(m)
      setItems(m.action_items || [])
    }).finally(() => setLoading(false))
  }, [id])

  async function patchMeeting(field, value) {
    const updated = await meetingsApi.update(id, { [field]: value })
    setMeeting((prev) => ({ ...prev, ...updated }))
  }

  async function patchDecision(idx, value) {
    const updated = [...(meeting.decisions || [])]
    updated[idx] = value
    await patchMeeting('decisions', updated)
  }

  async function removeDecision(idx) {
    const updated = (meeting.decisions || []).filter((_, i) => i !== idx)
    await patchMeeting('decisions', updated)
  }

  async function submitNewDecision(e) {
    e.preventDefault()
    if (!newDecision.trim()) return
    await patchMeeting('decisions', [...(meeting.decisions || []), newDecision.trim()])
    setNewDecision('')
    setAddingDecision(false)
  }

  async function handleDelete() {
    setDeleting(true)
    setDeleteError(null)
    try {
      await meetingsApi.delete(id)
      navigate('/meetings')
    } catch (e) {
      setDeleteError(e.message)
      setDeleting(false)
      setDeleteConfirm(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  if (!meeting) {
    return (
      <div className="px-6 py-12 text-center">
        <p className="text-slate-500">Meeting not found.</p>
        <Link to="/meetings" className="btn-secondary mt-4">Back to Meetings</Link>
      </div>
    )
  }

  const openCount = items.filter((i) => i.status !== 'done').length

  return (
    <div className="px-6 py-8 max-w-3xl mx-auto">
      {/* Back */}
      <Link to="/meetings" className="btn-ghost mb-5 -ml-2 text-slate-500">
        <ArrowLeft className="w-4 h-4" /> Meetings
      </Link>

      {/* Header card */}
      <div className="card p-6 mb-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-2">
              <span
                className={clsx(
                  'flex items-center gap-1.5 text-xs font-medium px-2 py-0.5 rounded-full',
                  meeting.source === 'audio' ? 'bg-brand-50 text-brand-600' : 'bg-amber-50 text-amber-600'
                )}
              >
                {meeting.source === 'audio' ? <Mic className="w-3 h-3" /> : <FileText className="w-3 h-3" />}
                {meeting.source === 'audio' ? 'Audio recording' : 'Text transcript'}
              </span>
              <span className="flex items-center gap-1 text-xs text-slate-400">
                <Calendar className="w-3 h-3" />
                {format(new Date(meeting.date), 'MMMM d, yyyy')}
              </span>
              {meeting.telegram_username && (
                <span className="flex items-center gap-1 text-xs text-slate-400">
                  <User className="w-3 h-3" />@{meeting.telegram_username}
                </span>
              )}
            </div>
            <h1 className="text-xl font-bold text-slate-900 leading-tight">
              <EditableText value={meeting.title || ''} onSave={(v) => patchMeeting('title', v)} />
            </h1>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {deleteConfirm ? (
              <>
                <span className="text-xs text-slate-500 whitespace-nowrap">Delete meeting?</span>
                <button
                  onClick={handleDelete}
                  disabled={deleting}
                  className="text-xs px-2.5 py-1 bg-rose-50 text-rose-600 hover:bg-rose-100 rounded font-medium transition-colors cursor-pointer border border-rose-200"
                >
                  {deleting ? 'Deleting…' : 'Confirm'}
                </button>
                <button
                  onClick={() => { setDeleteConfirm(false); setDeleteError(null) }}
                  className="text-xs px-2.5 py-1 bg-slate-100 text-slate-500 hover:bg-slate-200 rounded transition-colors cursor-pointer"
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                onClick={() => setDeleteConfirm(true)}
                className="btn-ghost text-slate-400 hover:text-rose-500 hover:bg-rose-50 cursor-pointer"
                aria-label="Delete meeting"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {deleteError && (
          <p className="text-xs text-rose-500 mt-3">{deleteError}</p>
        )}

        {/* Topic tags */}
        {meeting.topics?.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-4">
            {meeting.topics.map((t) => (
              <span key={t} className="text-xs px-2.5 py-1 bg-slate-100 text-slate-600 rounded-full font-medium">
                {t}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-4">
        {/* Summary */}
        <Section title="Summary">
          <EditableText
            value={meeting.summary || ''}
            multiline
            onSave={(v) => patchMeeting('summary', v)}
            className="text-sm text-slate-700 leading-relaxed"
          />
        </Section>

        {/* Decisions */}
        <Section title={`Decisions (${(meeting.decisions || []).length})`}>
          {(meeting.decisions || []).length === 0 ? (
            <p className="text-sm text-slate-400 italic">No decisions recorded.</p>
          ) : (
            <ul className="space-y-2">
              {(meeting.decisions || []).map((d, i) => (
                <li key={i} className="flex items-start gap-3 group">
                  <span className="w-5 h-5 rounded-full bg-brand-100 text-brand-700 text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5">
                    {i + 1}
                  </span>
                  <EditableText
                    value={d}
                    onSave={(v) => patchDecision(i, v)}
                    className="flex-1 text-sm text-slate-700 leading-relaxed"
                  />
                  <button
                    onClick={() => removeDecision(i)}
                    className="opacity-0 group-hover:opacity-100 transition-opacity text-slate-300 hover:text-rose-400 p-0.5"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {addingDecision ? (
            <form onSubmit={submitNewDecision} className="mt-3 flex gap-2">
              <input
                autoFocus
                className="input text-sm flex-1"
                placeholder="Decision…"
                value={newDecision}
                onChange={(e) => setNewDecision(e.target.value)}
                required
              />
              <button type="submit" className="btn-primary py-1 px-3 text-xs">Add</button>
              <button
                type="button"
                onClick={() => { setAddingDecision(false); setNewDecision('') }}
                className="btn-secondary py-1 px-3 text-xs"
              >
                Cancel
              </button>
            </form>
          ) : (
            <button
              onClick={() => setAddingDecision(true)}
              className="btn-ghost text-xs gap-1 mt-3 text-brand-600 hover:bg-brand-50"
            >
              <Plus className="w-3 h-3" /> Add decision
            </button>
          )}
        </Section>

        {/* Action items */}
        <Section title={`Action Items (${openCount} open / ${items.length} total)`}>
          {items.length === 0 ? (
            <p className="text-sm text-slate-400 italic mb-3">No action items yet.</p>
          ) : (
            <div className="space-y-2 mb-3">
              {items.map((item) => (
                <ActionItemRow
                  key={item.id}
                  item={item}
                  onUpdate={(updated) => setItems((prev) => prev.map((i) => (i.id === updated.id ? updated : i)))}
                  onDelete={(deletedId) => setItems((prev) => prev.filter((i) => i.id !== deletedId))}
                />
              ))}
            </div>
          )}
          <AddActionItemForm
            meetingId={id}
            onAdd={(item) => setItems((prev) => [...prev, item])}
          />
        </Section>

        {/* Transcript */}
        {meeting.transcript && (
          <Section title="Full Transcript" defaultOpen={false}>
            <div className="bg-slate-50 rounded-lg p-4 text-xs text-slate-600 leading-relaxed font-mono whitespace-pre-wrap max-h-96 overflow-y-auto">
              {meeting.transcript}
            </div>
          </Section>
        )}
      </div>
    </div>
  )
}

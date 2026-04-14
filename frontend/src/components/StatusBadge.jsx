import clsx from 'clsx'

const config = {
  todo: { label: 'To Do', classes: 'bg-slate-100 text-slate-600' },
  in_progress: { label: 'In Progress', classes: 'bg-blue-50 text-blue-700' },
  done: { label: 'Done', classes: 'bg-emerald-50 text-emerald-700' },
  blocked: { label: 'Blocked', classes: 'bg-rose-50 text-rose-700' },
}

const dotColor = {
  todo: 'bg-slate-400',
  in_progress: 'bg-blue-500',
  done: 'bg-emerald-500',
  blocked: 'bg-rose-500',
}

export default function StatusBadge({ status, size = 'sm' }) {
  const cfg = config[status] || config.todo
  return (
    <span
      className={clsx(
        'badge gap-1.5',
        cfg.classes,
        size === 'xs' && 'text-xs px-2 py-0.5'
      )}
    >
      <span className={clsx('w-1.5 h-1.5 rounded-full shrink-0', dotColor[status] || 'bg-slate-400')} />
      {cfg.label}
    </span>
  )
}

import type { ReactNode, DragEventHandler } from 'react'

export interface DragHandleProps {
  draggable?: true
  onDragStart?: DragEventHandler
  onDragOver?: DragEventHandler
  onDrop?: DragEventHandler
  onDragEnd?: DragEventHandler
}

interface PanelHeaderProps {
  title: string
  icon?: string
  actions?: ReactNode
  className?: string
  dragHandleProps?: DragHandleProps
}

export function PanelHeader({ title, icon, actions, className = '', dragHandleProps }: PanelHeaderProps) {
  return (
    <div
      className={`flex items-center justify-between px-4 py-3 border-b border-slate-200 select-none ${dragHandleProps ? 'cursor-grab active:cursor-grabbing' : ''} ${className}`}
      draggable={dragHandleProps?.draggable}
      onDragStart={dragHandleProps?.onDragStart}
      onDragOver={dragHandleProps?.onDragOver}
      onDrop={dragHandleProps?.onDrop}
      onDragEnd={dragHandleProps?.onDragEnd}
    >
      <div className="flex items-center gap-2">
        {icon && <span className="material-symbols-outlined text-primary text-lg">{icon}</span>}
        <h3 className="text-sm font-bold text-slate-900">{title}</h3>
      </div>
      {actions && <div className="flex items-center gap-1">{actions}</div>}
    </div>
  )
}

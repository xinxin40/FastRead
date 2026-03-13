import { useReaderWorkspaceStore, type PanelType } from '@/app/store/useReaderWorkspaceStore'

const NAV_ITEMS: { mode: PanelType; icon: string; label: string }[] = [
  { mode: 'translation', icon: 'translate', label: 'Translation' },
  { mode: 'questions', icon: 'help_outline', label: 'Questions' },
  { mode: 'chat', icon: 'forum', label: 'AI Chat' },
]

export function ReaderSidebar() {
  const { activePanels, togglePanel } = useReaderWorkspaceStore()

  return (
    <nav className="w-14 border-r border-slate-200 bg-white flex flex-col items-center py-6 gap-6 shrink-0">
      {NAV_ITEMS.map((item) => (
        <button
          key={item.mode}
          className={`relative group cursor-pointer p-2 rounded-lg transition-colors ${
            activePanels.includes(item.mode)
              ? 'text-primary bg-primary/5'
              : 'text-slate-400 hover:text-primary'
          }`}
          onClick={() => togglePanel(item.mode, 'add')}
          onContextMenu={(e) => { e.preventDefault(); togglePanel(item.mode, 'remove') }}
          title={item.label}
        >
          <span className="material-symbols-outlined">{item.icon}</span>
        </button>
      ))}
    </nav>
  )
}

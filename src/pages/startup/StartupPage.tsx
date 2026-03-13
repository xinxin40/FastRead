import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useSettingsStore } from '@/app/store/useSettingsStore'
import { useAppStore } from '@/app/store/useAppStore'

const INIT_STEPS = [
  { key: 'config', label: 'Loading configuration' },
  { key: 'dirs', label: 'Checking directories' },
  { key: 'ready', label: 'Preparing workspace' },
]

export function StartupPage() {
  const navigate = useNavigate()
  const { loadSettings, isConfigured, status } = useSettingsStore()
  const { setBootStatus } = useAppStore()
  const [currentStep, setCurrentStep] = useState(0)
  const [progress, setProgress] = useState(0)

  useEffect(() => {
    let cancelled = false

    async function boot() {
      setBootStatus('initializing')
      setCurrentStep(0)
      setProgress(20)

      await loadSettings()
      if (cancelled) return

      setCurrentStep(1)
      setProgress(60)

      await new Promise((r) => setTimeout(r, 400))
      if (cancelled) return

      setCurrentStep(2)
      setProgress(100)

      await new Promise((r) => setTimeout(r, 300))
      if (cancelled) return

      setBootStatus('ready')

      if (isConfigured()) {
        navigate('/library', { replace: true })
      } else {
        navigate('/settings', { replace: true })
      }
    }

    boot()
    return () => { cancelled = true }
  }, [])

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-background-light">
      <div className="w-full max-w-[520px] px-6 py-12 flex flex-col items-center">
        {/* Logo */}
        <div className="mb-12 flex flex-col items-center gap-4">
          <div className="w-20 h-20 bg-primary flex items-center justify-center rounded-xl shadow-lg shadow-primary/20">
            <span className="material-symbols-outlined text-white text-5xl">auto_stories</span>
          </div>
          <div className="text-center">
            <h1 className="text-4xl font-bold tracking-tight text-slate-900 mb-2">FastRead</h1>
            <p className="text-slate-500 text-sm font-medium uppercase tracking-widest">
              Scientific Research AI
            </p>
          </div>
        </div>

        {/* Progress Card */}
        <div className="w-full bg-white border border-slate-200 rounded-xl p-8 shadow-sm">
          <div className="flex flex-col gap-4 mb-8">
            <div className="flex items-center justify-between">
              <span className="text-slate-700 font-medium text-sm flex items-center gap-2">
                <span className="material-symbols-outlined text-primary text-sm animate-pulse">
                  sync
                </span>
                Initializing research environment...
              </span>
              <span className="text-primary font-bold text-sm">{progress}%</span>
            </div>
            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-primary rounded-full transition-all duration-500"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>

          <div className="space-y-4">
            {INIT_STEPS.map((step, idx) => (
              <div key={step.key} className="flex items-center gap-3 py-1">
                {idx < currentStep ? (
                  <div className="flex items-center justify-center w-5 h-5 rounded-full bg-primary text-white">
                    <span className="material-symbols-outlined text-xs font-bold">check</span>
                  </div>
                ) : idx === currentStep ? (
                  <div className="flex items-center justify-center w-5 h-5 rounded-full border-2 border-primary">
                    <div className="w-2 h-2 rounded-full bg-primary animate-pulse" />
                  </div>
                ) : (
                  <div className="flex items-center justify-center w-5 h-5 rounded-full border-2 border-slate-300" />
                )}
                <span
                  className={`text-sm font-medium ${
                    idx <= currentStep ? 'text-slate-700' : 'text-slate-400'
                  }`}
                >
                  {step.label}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useSettingsStore } from '@/app/store/useSettingsStore'
import { Button, Input } from '@/shared/ui'

export function SettingsPage() {
  const navigate = useNavigate()
  const { settings, loadSettings, saveSettings, status } = useSettingsStore()

  const [form, setForm] = useState({
    readingRootDir: '',
    internalDataRootDir: '',
    proxyUrl: '',
    baseUrl: '',
    apiKey: '',
    defaultModel: '',
    translationModel: '',
    chatModel: '',
    summaryModel: '',
  })

  useEffect(() => {
    loadSettings()
  }, [])

  useEffect(() => {
    if (settings) {
      setForm({ ...settings })
    }
  }, [settings])

  const updateField = (field: string, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }))
  }

  const handleSave = async () => {
    const ok = await saveSettings(form)
    if (ok) {
      navigate('/library', { replace: true })
    }
  }

  return (
    <div className="min-h-screen bg-background-light">
      {/* Header */}
      <header className="sticky top-0 z-50 w-full border-b border-slate-200 bg-white/80 backdrop-blur-md px-6 py-3">
        <div className="max-w-3xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex items-center justify-center size-9 bg-primary rounded-lg text-white">
              <span className="material-symbols-outlined">auto_stories</span>
            </div>
            <h2 className="text-xl font-extrabold tracking-tight text-slate-900">FastRead</h2>
          </div>
          <Button variant="ghost" onClick={() => navigate('/library')}>
            Skip to Library
          </Button>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-6 py-10">
        <div className="mb-8">
          <h1 className="text-3xl font-black tracking-tight text-slate-900">Settings</h1>
          <p className="text-slate-500 mt-1">Configure directories and API connections</p>
        </div>

        <div className="space-y-8">
          {/* Directory Settings */}
          <section className="bg-white border border-slate-200 rounded-xl p-6">
            <h3 className="text-base font-bold text-slate-900 mb-4 flex items-center gap-2">
              <span className="material-symbols-outlined text-primary text-lg">folder</span>
              Directory Configuration
            </h3>
            <div className="space-y-4">
              <Input
                label="Reading Root Directory"
                placeholder="D:\Papers\Reading"
                value={form.readingRootDir}
                onChange={(e) => updateField('readingRootDir', e.target.value)}
              />
              <Input
                label="Internal Data Directory"
                placeholder="D:\Papers\FastRead-Data"
                value={form.internalDataRootDir}
                onChange={(e) => updateField('internalDataRootDir', e.target.value)}
              />
            </div>
          </section>

          {/* Network / Proxy Settings */}
          <section className="bg-white border border-slate-200 rounded-xl p-6">
            <h3 className="text-base font-bold text-slate-900 mb-4 flex items-center gap-2">
              <span className="material-symbols-outlined text-primary text-lg">language</span>
              Network &amp; Proxy
            </h3>
            <div className="space-y-4">
              <Input
                label="HTTP Proxy (optional)"
                placeholder="http://127.0.0.1:7890"
                value={form.proxyUrl}
                onChange={(e) => updateField('proxyUrl', e.target.value)}
              />
              <p className="text-xs text-slate-400">
                Leave empty to use system proxy (Clash / V2Ray etc.). Set explicitly if arXiv downloads are slow.
              </p>
            </div>
          </section>

          {/* API Settings */}
          <section className="bg-white border border-slate-200 rounded-xl p-6">
            <h3 className="text-base font-bold text-slate-900 mb-4 flex items-center gap-2">
              <span className="material-symbols-outlined text-primary text-lg">key</span>
              API Configuration
            </h3>
            <div className="space-y-4">
              <Input
                label="Base URL"
                placeholder="https://generativelanguage.googleapis.com/v1beta"
                value={form.baseUrl}
                onChange={(e) => updateField('baseUrl', e.target.value)}
              />
              <Input
                label="API Key"
                type="password"
                placeholder="Your API key"
                value={form.apiKey}
                onChange={(e) => updateField('apiKey', e.target.value)}
              />
            </div>
          </section>

          {/* Model Settings */}
          <section className="bg-white border border-slate-200 rounded-xl p-6">
            <h3 className="text-base font-bold text-slate-900 mb-4 flex items-center gap-2">
              <span className="material-symbols-outlined text-primary text-lg">smart_toy</span>
              Model Configuration
            </h3>
            <div className="space-y-4">
              <Input
                label="Default Model"
                placeholder="gemini-2.5-pro"
                value={form.defaultModel}
                onChange={(e) => updateField('defaultModel', e.target.value)}
              />
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Input
                  label="Translation Model"
                  placeholder="Same as default"
                  value={form.translationModel}
                  onChange={(e) => updateField('translationModel', e.target.value)}
                />
                <Input
                  label="Chat Model"
                  placeholder="Same as default"
                  value={form.chatModel}
                  onChange={(e) => updateField('chatModel', e.target.value)}
                />
                <Input
                  label="Summary Model"
                  placeholder="Same as default"
                  value={form.summaryModel}
                  onChange={(e) => updateField('summaryModel', e.target.value)}
                />
              </div>
            </div>
          </section>

          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => navigate('/library')}>
              Cancel
            </Button>
            <Button onClick={handleSave} loading={status === 'saving'}>
              Save & Continue
            </Button>
          </div>
        </div>
      </main>
    </div>
  )
}

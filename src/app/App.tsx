import { HashRouter, Routes, Route, Navigate } from 'react-router-dom'
import { StartupPage } from '@/pages/startup/StartupPage'
import { LibraryPage } from '@/pages/library/LibraryPage'
import { SettingsPage } from '@/pages/settings/SettingsPage'
import { ReaderPage } from '@/pages/reader/ReaderPage'

export function App() {
  return (
    <HashRouter>
      <Routes>
        <Route path="/" element={<StartupPage />} />
        <Route path="/library" element={<LibraryPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/reader/:projectId" element={<ReaderPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </HashRouter>
  )
}

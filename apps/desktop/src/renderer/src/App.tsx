import { useState, useEffect } from 'react'
import { HomePage } from './pages/HomePage'
import { RecordDetailPage } from './pages/RecordDetailPage'
import { SettingsPage } from './pages/SettingsPage'
import { OverlayPage } from './pages/OverlayPage'

type Route = 'home' | 'detail' | 'settings' | 'overlay'

export function App(): JSX.Element {
  const [route, setRoute] = useState<Route>('home')
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null)

  useEffect(() => {
    const hash = window.location.hash
    if (hash === '#/overlay') {
      setRoute('overlay')
    }
  }, [])

  if (route === 'overlay') {
    return <OverlayPage />
  }

  if (route === 'settings') {
    return <SettingsPage onBack={() => setRoute('home')} />
  }

  if (route === 'detail' && selectedRecordId) {
    return (
      <RecordDetailPage
        recordId={selectedRecordId}
        onBack={() => setRoute('home')}
      />
    )
  }

  return (
    <div className="relative">
      <HomePage
        onSelectRecord={(id) => {
          setSelectedRecordId(id)
          setRoute('detail')
        }}
      />
      <button
        onClick={() => setRoute('settings')}
        className="fixed bottom-4 right-4 w-9 h-9 bg-white border border-gray-200 rounded-full shadow-md flex items-center justify-center text-gray-500 hover:text-indigo-500 hover:border-indigo-200 transition-all z-50"
        title="设置"
      >
        ⚙️
      </button>
    </div>
  )
}

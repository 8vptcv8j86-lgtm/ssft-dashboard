import { useEffect, useState } from 'react'
import Dashboard from './Dashboard'
import LegalPage from './LegalPage'

function currentPath() {
  return window.location.pathname.replace(/\/+$/, '') || '/'
}

export default function App() {
  const [path, setPath] = useState(currentPath)

  useEffect(() => {
    const onPop = () => setPath(currentPath())
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const navigate = (next: string) => {
    if (next !== path) {
      window.history.pushState({}, '', next)
      setPath(next)
      window.scrollTo(0, 0)
    }
  }

  if (path === '/privacy') return <LegalPage kind="privacy" onNavigate={navigate} />
  if (path === '/terms') return <LegalPage kind="terms" onNavigate={navigate} />
  return <Dashboard onNavigate={navigate} />
}

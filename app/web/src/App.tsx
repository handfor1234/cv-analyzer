import { useEffect, useState } from 'react'
import { api, Meta } from './api'
import Overview from './pages/Overview'
import Search from './pages/Search'
import Agent from './pages/Agent'
import Assistant from './pages/Assistant'
import Skills from './pages/Skills'
import Dashboard from './pages/Dashboard'

const ROUTES = [
  { path: 'recherche', label: 'Recherche' },
  { path: 'agent', label: 'Agent' },
  { path: 'assistant', label: 'Assistant' },
  { path: 'competences', label: 'Compétences' },
  { path: 'tableau-de-bord', label: 'Tableau de bord' },
]

const useHash = () => {
  const get = () => location.hash.replace(/^#\/?/, '') || 'accueil'
  const [h, setH] = useState(get)
  useEffect(() => { const f = () => setH(get()); window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f) }, [])
  return h
}

export default function App() {
  const route = useHash()
  const [meta, setMeta] = useState<Meta | null>(null)
  const [online, setOnline] = useState<boolean | null>(null)

  useEffect(() => { api.meta().then(m => { setMeta(m); setOnline(true) }).catch(() => setOnline(false)) }, [])
  useEffect(() => { window.scrollTo(0, 0) }, [route])

  const Page: any = { accueil: Overview, recherche: Search, agent: Agent, assistant: Assistant, competences: Skills, 'tableau-de-bord': Dashboard }[route] ?? Overview

  return (
    <div className="shell">
      <header className="topnav">
        <div className="topnav-in">
          <a className="brand" href="#/accueil" aria-label="CV Analyzer, accueil"><span className="brand-mark" aria-hidden="true">CV</span><span className="t">CV Analyzer</span></a>
          <nav className="nav" aria-label="Navigation principale">
            {ROUTES.map(r => <a key={r.path} href={`#/${r.path}`} className={r.path === route ? 'is-on' : undefined} aria-current={r.path === route ? 'page' : undefined}>{r.label}</a>)}
          </nav>
          <div className="nav-status" title="Statut du service local">
            <span className={`dot${online === false ? ' off' : ''}`} />{online === false ? 'API hors ligne' : meta ? `local · ${meta.model}` : 'connexion…'}
          </div>
        </div>
      </header>
      <main><Page meta={meta} /></main>
      <footer className="footer">
        <div className="footer-in">
          <div><b>CV Analyzer</b><p>Traitement local, CV anonymisés. L’agent propose une liste ordonnée, il ne décide pas d’une embauche et refuse toute demande de données personnelles.</p></div>
          <div className="links">{ROUTES.map(r => <a key={r.path} href={`#/${r.path}`}>{r.label}</a>)}</div>
        </div>
      </footer>
    </div>
  )
}

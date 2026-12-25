import { useEffect, useState } from 'react'
import { api, useUsage } from '../api'
import { Alert, Bars, Empty, Spark, Spinner, fr, nf } from '../ui'

const SOURCES = [['all', 'Tout'], ['real', 'Usage réel'], ['simulated', 'Simulé']] as const
const FEATURE_FR: Record<string, string> = { search: 'Recherche', agent: 'Agent', assistant: 'Assistant', skills: 'Compétences', cv: 'Ouverture de CV', overview: 'Accueil', dashboard: 'Tableau de bord' }
const fmtDur = (s: number) => (s >= 60 ? `${Math.floor(s / 60)} min ${Math.round(s % 60)} s` : `${Math.round(s)} s`)

export default function Dashboard() {
  useUsage('dashboard')
  const [source, setSource] = useState<'all' | 'real' | 'simulated'>('all')
  const [d, setD] = useState<any>(null)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => { setD(null); setErr(null); api.analytics(source).then(setD).catch(e => setErr(String(e.message || e))) }, [source])
  const k = d?.kpis

  return (
    <div className="page">
      <header className="page-head">
        <div className="at-kicker">Tableau de bord</div>
        <h1>L’usage de la plateforme</h1>
        <p>Événements anonymes (identifiant de session aléatoire, aucune donnée personnelle) enregistrés dans SQLite.</p>
      </header>

      <div className="dash-tools">
        <div className="at-seg" role="group" aria-label="Source des données">
          {SOURCES.map(([v, l]) => <button key={v} aria-pressed={source === v} onClick={() => setSource(v)}>{l}</button>)}
        </div>
      </div>

      {err && <Alert title="Chargement impossible">{err}</Alert>}
      {!d && !err && <Spinner label="Chargement des indicateurs…" />}
      {d && k.events === 0 && <Empty title="Aucun événement pour cette source" hint="Utilisez l’application ou choisissez « Simulé »." />}
      {d && k.events > 0 && (
        <>
          <div className="kpi-stack">
            <div className="at-kpis">
              <div className="at-kpi"><span className="at-kpi-label">Sessions</span><span className="at-kpi-value">{nf(k.sessions)}</span><span className="at-kpi-sub">{nf(k.events)} événements</span></div>
              <div className="at-kpi"><span className="at-kpi-label">Recherches</span><span className="at-kpi-value">{nf(k.searches)}</span><span className="at-kpi-sub">requêtes libres</span></div>
              <div className="at-kpi"><span className="at-kpi-label">Exécutions de l’agent</span><span className="at-kpi-value">{nf(k.agent_runs)}</span><span className="at-kpi-sub">durée moyenne {fmtDur(k.avg_agent_latency_s)}</span></div>
              <div className="at-kpi"><span className="at-kpi-label">Questions à l’assistant</span><span className="at-kpi-value">{nf(k.questions)}</span><span className="at-kpi-sub">réponses sourcées</span></div>
            </div>
            <div className="at-kpis">
              <div className="at-kpi"><span className="at-kpi-label">Temps moyen par session</span><span className="at-kpi-value">{fmtDur(k.avg_session_s)}</span><span className="at-kpi-sub">pages vues cumulées</span></div>
              <div className="at-kpi"><span className="at-kpi-label">Note moyenne de l’agent</span><span className="at-kpi-value">{k.avg_rating ? `${String(k.avg_rating).replace('.', ',')} / 5` : '–'}</span><span className="at-kpi-sub">évaluations humaines</span></div>
              <div className="at-kpi"><span className="at-kpi-label">Demandes refusées</span><span className="at-kpi-value">{nf(k.refusals)}</span><span className="at-kpi-sub">hors périmètre ou données personnelles</span></div>
            </div>
          </div>

          <section className="at-card chart-card main-chart">
            <div className="row-between"><h2>Activité quotidienne</h2><span className="at-muted small">événements par jour</span></div>
            <Spark points={d.daily} />
          </section>

          <div className="lists a">
            <section className="at-card chart-card"><h2>Domaines recherchés</h2><Bars rows={d.domains.map((x: any) => ({ label: fr(x.domain), value: x.n }))} /></section>
            <section className="at-card chart-card"><h2>Fonctionnalités utilisées</h2><Bars rows={d.features.map((x: any) => ({ label: FEATURE_FR[x.feature] ?? x.feature, value: x.n }))} /></section>
          </div>
          <div className="lists b">
            <section className="at-card chart-card"><h2>Temps passé par page</h2><Bars rows={d.time_by_feature.map((x: any) => ({ label: FEATURE_FR[x.feature] ?? x.feature, value: x.seconds }))} format={fmtDur} /></section>
            <section className="at-card chart-card"><h2>Notes de pertinence de l’agent</h2>
              {d.ratings.length ? <Bars rows={d.ratings.map((x: any) => ({ label: `${x.rating} / 5`, value: x.n }))} /> : <Empty title="Aucune note pour l’instant" hint="Évaluez une présélection dans l’espace Agent." />}</section>
          </div>
        </>
      )}
    </div>
  )
}

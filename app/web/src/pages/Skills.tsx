import { useEffect, useMemo, useState } from 'react'
import { api, useUsage } from '../api'
import { Alert, Empty, Pill, Spinner, fr } from '../ui'

export default function Skills() {
  useUsage('skills')
  const [data, setData] = useState<Awaited<ReturnType<typeof api.skills>> | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  useEffect(() => { api.skills().then(setData).catch(e => setErr(String(e.message || e))); api.event('skills', 'skills_view') }, [])

  const clusters = useMemo(() => {
    if (!data) return []
    return Object.entries(data.clusters)
      .map(([id, c]) => ({ id, ...c, shown: c.skills.filter(s => s.includes(q.toLowerCase())) }))
      .sort((a, b) => b.skills.length - a.skills.length)
  }, [data, q])
  const visible = clusters.filter(c => !q || c.shown.length > 0)

  return (
    <div className="page">
      <header className="page-head">
        <div className="at-kicker">Compétences</div>
        <h1>Les compétences du corpus, regroupées par famille</h1>
        <p>Chaque compétence est représentée par les CV où elle apparaît ; un regroupement automatique (K-means) rassemble celles qui vont ensemble.</p>
      </header>
      <label className="at-field" style={{ maxWidth: 520 }}>
        <span className="at-field-label">Filtrer les compétences</span>
        <input className="at-input" value={q} onChange={e => setQ(e.target.value)} placeholder="ex. ledger, server, menu" />
      </label>
      {err && <div style={{ marginTop: 16 }}><Alert title="Chargement impossible">{err}</Alert></div>}
      {!data && !err && <Spinner label="Chargement des familles…" />}
      {data && visible.length === 0 && <div style={{ marginTop: 18 }}><Empty title="Aucune compétence ne correspond" hint="Essayez un autre terme." /></div>}
      <div className="grid cols-3 clusters">
        {visible.map(c => {
          const full = open === c.id
          const list = q ? c.shown : full ? c.skills : c.skills.slice(0, 14)
          return (
            <section className="at-card cluster" key={c.id}>
              <div className="row-between"><div className="at-kicker">Famille {Number(c.id) + 1}</div><Pill>{c.skills.length} compétences</Pill></div>
              <h2>{fr(c.domain)}</h2>
              <div className="chips">{list.map(s => <span className="chip" key={s}>{s}</span>)}</div>
              {!q && c.skills.length > 14 && <button className="at-btn at-btn-secondary" style={{ justifySelf: 'start' }} onClick={() => setOpen(full ? null : c.id)} aria-expanded={full}>{full ? 'Réduire' : `Voir les ${c.skills.length - 14} autres`}</button>}
            </section>
          )
        })}
      </div>
    </div>
  )
}

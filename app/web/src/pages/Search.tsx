import { FormEvent, useState } from 'react'
import { api, Card, Meta, useUsage } from '../api'
import CvDrawer from '../CvDrawer'
import { Alert, Empty, Meter, Pill, Spinner, fr, pct, Domain } from '../ui'

const EXAMPLES = ['executive chef menu development kitchen', 'general ledger reconciliation financial statements', 'Active Directory server administration', 'recruitment benefits HRIS', 'lesson plans classroom curriculum']

export default function Search({ meta }: { meta: Meta | null }) {
  useUsage('search')
  const [q, setQ] = useState('')
  const [domain, setDomain] = useState<string | null>(null)
  const [res, setRes] = useState<Awaited<ReturnType<typeof api.search>> | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [open, setOpen] = useState<string | null>(null)

  const run = async (query = q, dom = domain) => {
    if (!query.trim()) return
    setBusy(true); setErr(null)
    try { setRes(await api.search(query, 12, dom)) } catch (e: any) { setErr(String(e.message || e)) } finally { setBusy(false) }
  }
  const submit = (e: FormEvent) => { e.preventDefault(); run() }
  const pick = (d: string | null) => { setDomain(d); if (q.trim()) run(q, d) }

  return (
    <div className="page">
      <header className="page-head">
        <div className="at-kicker">Recherche</div>
        <h1>Retrouver les profils les plus proches d’une requête</h1>
        <p>Les CV sont en anglais : formulez la requête avec les termes du métier.</p>
      </header>

      <form className="searchbar" onSubmit={submit}>
        <input className="at-input" value={q} onChange={e => setQ(e.target.value)} placeholder="ex. executive chef menu development" aria-label="Requête" />
        <button className="at-btn at-btn-lg" disabled={busy || !q.trim()} aria-busy={busy}>Rechercher</button>
      </form>
      <div className="chips sp">{EXAMPLES.map(x => <button key={x} className="at-chip" aria-pressed="false" onClick={() => { setQ(x); run(x) }}>{x}</button>)}</div>

      <div className="filters" role="group" aria-label="Filtrer par domaine prédit">
        <button className="at-chip" aria-pressed={domain === null} onClick={() => pick(null)}>Tous les domaines</button>
        {meta?.domains.map(d => <button key={d} className="at-chip" aria-pressed={domain === d} onClick={() => pick(d)}>{fr(d)}</button>)}
      </div>

      {err && <Alert title="La recherche a échoué">{err}</Alert>}
      {busy && <Spinner label="Recherche en cours…" />}
      {res && !busy && (
        <>
          <div className="result-head">
            <span>Domaine détecté pour la requête : <b style={{ color: 'var(--ink)' }}>{fr(res.query_domain)}</b> <span className="mono faint">({pct(res.query_probs[0].p)})</span></span>
            <span className="mono faint">{res.results.length} résultats · {res.ms} ms</span>
          </div>
          {res.results.length === 0 && <Empty title="Aucun CV trouvé" hint="Essayez d’autres termes ou retirez le filtre de domaine." />}
          <ol className="results">
            {res.results.map((c: Card, i) => (
              <li key={c.id}>
                <button className="at-card result" onClick={() => setOpen(c.id)}>
                  <div className="row-between">
                    <div className="at-row" style={{ gap: 10 }}>
                      <span className="rk">{String(i + 1).padStart(2, '0')}</span>
                      <span className="mono" style={{ fontWeight: 500 }}>CV {c.id}</span>
                      <Domain d={c.predicted} />
                    </div>
                    <div className="sc"><span className="mono">{c.score?.toFixed(2)}</span><Meter value={(c.score ?? 0) / (res.results[0].score || 1)} label="Similarité relative" /></div>
                  </div>
                  <p className="snip">{c.snippet}…</p>
                </button>
              </li>
            ))}
          </ol>
        </>
      )}
      {!res && !busy && !err && <Empty title="Aucune recherche pour l’instant" hint="Saisissez une requête ou choisissez un exemple ci-dessus." />}
      <CvDrawer id={open} onClose={() => setOpen(null)} />
    </div>
  )
}

import { useEffect, useRef, useState } from 'react'
import { api, AgentResult, Journal, useUsage } from '../api'
import CvDrawer from '../CvDrawer'
import { Alert, Empty, Icon, Meter, Pill, Spinner, Status, fr, pct, Domain } from '../ui'

const SAMPLES = [
  { t: 'Chef exécutif', v: 'We are hiring an executive chef to lead the kitchen of a busy restaurant. You will design seasonal menus, manage the culinary team, control food cost and ensure health and safety compliance. Previous experience as a sous chef is required.' },
  { t: 'Comptable', v: 'Looking for a staff accountant to maintain the general ledger, prepare journal entries and bank reconciliations, support month-end closing and produce financial statements. Experience with accounts payable and fixed assets is a plus.' },
  { t: 'Administrateur systèmes', v: 'Our company is seeking a systems administrator to manage servers and the corporate network. Responsibilities include Active Directory administration, hardware and software troubleshooting, backup and security of the IT infrastructure, and user support.' },
  { t: 'Généraliste RH', v: 'Job opening for an HR generalist: you will handle recruitment and onboarding, employee relations, compensation and benefits administration, and maintain the HRIS. Knowledge of employment law and performance management is expected.' },
]
const KIND: Record<string, string> = { llm: 'Modèle', tool: 'Outil', fallback: 'Vérification', guard: 'Garde-fou' }
const TOOL_FR: Record<string, string> = { classify_domain: 'Classer le domaine', search_cvs: 'Rechercher les CV', rank_candidates: 'Classer les candidats', extract_skills: 'Extraire les compétences', plan: 'Choisir la prochaine action', refused: 'Demande refusée' }

export default function Agent() {
  useUsage('agent')
  const [offer, setOffer] = useState('')
  const [job, setJob] = useState<string | null>(null)
  const [journal, setJournal] = useState<Journal[]>([])
  const [result, setResult] = useState<AgentResult | null>(null)
  const [status, setStatus] = useState<'idle' | 'running' | 'done' | 'error' | 'refused'>('idle')
  const [msg, setMsg] = useState<string | null>(null)
  const [elapsed, setElapsed] = useState(0)
  const [open, setOpen] = useState<string | null>(null)
  const [rating, setRating] = useState<number | null>(null)
  const [saved, setSaved] = useState(false)
  const timer = useRef<number | null>(null)

  useEffect(() => () => { if (timer.current) window.clearInterval(timer.current) }, [])
  useEffect(() => { if (saved) { const t = window.setTimeout(() => setSaved(false), 3200); return () => window.clearTimeout(t) } }, [saved])

  const start = async () => {
    setStatus('running'); setResult(null); setJournal([]); setMsg(null); setRating(null); setSaved(false); setElapsed(0)
    try {
      const r = await api.agentRun(offer)
      if (r.refused) { setStatus('refused'); setMsg(r.message ?? 'Demande refusée.'); return }
      setJob(r.job_id)
      timer.current = window.setInterval(async () => {
        try {
          const s = await api.agentStatus(r.job_id)
          setJournal(s.journal); setElapsed(s.elapsed)
          if (s.status === 'done' || s.status === 'error') {
            window.clearInterval(timer.current!); timer.current = null
            if (s.status === 'done') { setResult(s.result); setStatus('done') } else { setStatus('error'); setMsg(s.error ?? 'Erreur inconnue') }
          }
        } catch { /* transient network error: keep polling */ }
      }, 1500)
    } catch (e: any) { setStatus('error'); setMsg(String(e.message || e)) }
  }
  const save = () => { if (rating) { api.event('agent', 'agent_rating', { rating, meta: { job } }); setSaved(true) } }

  return (
    <div className="page">
      <header className="page-head">
        <div className="at-kicker">Agent</div>
        <h1>De l’offre d’emploi au top 10 de candidats</h1>
        <p>L’agent choisit lui-même ses outils, vérifie le résultat et consigne chaque appel. Il propose une liste à un recruteur : la décision d’embauche reste humaine.</p>
      </header>

      <div className="split">
        <section className="at-form compact">
          <div className="at-kicker">Offre d’emploi · fictive, en anglais</div>
          <div className="chips">{SAMPLES.map(s => <button key={s.t} className="at-chip" aria-pressed={offer === s.v} onClick={() => setOffer(s.v)}>{s.t}</button>)}</div>
          <label className="at-field">
            <span className="at-field-label">Texte de l’offre</span>
            <textarea className="at-input" rows={9} value={offer} onChange={e => setOffer(e.target.value)} placeholder="Poste, missions, compétences attendues…" />
            <span className="at-field-help">{offer.trim() ? offer.trim().split(/\s+/).length : 0} mots</span>
          </label>
          <button className="at-btn at-btn-lg" style={{ justifySelf: 'start' }} onClick={start} disabled={status === 'running' || !offer.trim()} aria-busy={status === 'running'}>
            {status === 'running' ? <><span className="at-spinner" />Agent en cours…</> : 'Lancer l’agent'}
          </button>
          {status === 'refused' && <Alert title="Demande refusée">{msg}</Alert>}
          {status === 'error' && <Alert title="L’agent a échoué">{msg}</Alert>}
        </section>

        <section className="journal" aria-live="polite">
          <div className="row-between">
            <div className="at-kicker">Journal d’exécution</div>
            {status === 'running' && <Status kind="run">En cours · {elapsed.toFixed(0)} s</Status>}
            {status === 'done' && <Status kind="ok">Terminé</Status>}
            {status === 'error' && <Status kind="fail">Échec</Status>}
          </div>
          {journal.length === 0 && status !== 'running' && <div style={{ marginTop: 14 }}><Empty title="Aucune exécution" hint="Les étapes de l’agent apparaissent ici en temps réel." /></div>}
          {status === 'running' && journal.length === 0 && <Spinner label="Chargement du modèle local…" />}
          <div className="journal-body">
            {journal.map(j => (
              <div className="step" key={j.step}>
                <div className="at-round"><span className="n">Étape {j.step}</span><span className="bar" /><span className="at-pill">{j.seconds.toFixed(1)} s</span></div>
                <div className="at-changes">
                  <div className="at-kicker">{KIND[j.kind] ?? j.kind} · {TOOL_FR[j.name] ?? j.name}</div>
                  <span className="res">{j.result}</span>
                </div>
              </div>
            ))}
          </div>
          {status === 'running' && journal.length > 0 && <Spinner label="Étape suivante…" />}
        </section>
      </div>

      {result && (
        <section className="result-block">
          <div className="at-qpanel">
            <div className="at-kicker">Résultat de l’analyse</div>
            <div className="q">Présélection pour le domaine « {fr(result.domain)} »</div>
            <div className="at-meta">
              <Domain d={result.domain} />
              <Pill>{result.seconds.toFixed(0)} s</Pill>
              <Pill tone={result.tool_choice_ok >= 0.99 ? 'ok' : 'warn'}>outils choisis {Math.round(result.tool_choice_ok * 3)}/3</Pill>
              <Pill>{result.ranking.length} candidats</Pill>
            </div>
            <div className="chips skills">{result.skills.map(s => <span className="chip" key={s}>{s}</span>)}</div>
          </div>

          <h2>Top {result.ranking.length} des candidats</h2>
          <div className="tbl" role="table" aria-label="Candidats classés">
            <div className="tr th" role="row"><span>Rang</span><span>CV</span><span>Score</span><span>Similarité</span><span>Compétences</span><span>Domaine</span></div>
            {result.ranking.map((c, i) => (
              <button className="tr" role="row" key={c.id} onClick={() => setOpen(c.id)}>
                <span className="mono faint">{String(i + 1).padStart(2, '0')}</span>
                <span className="cell"><span className="mono" style={{ fontWeight: 500 }}>CV {c.id}</span><span><Domain d={c.predicted} /></span></span>
                <span className="cell"><span className="mono">{c.score?.toFixed(2)}</span><Meter value={c.score ?? 0} tone="ok" /></span>
                <span className="cell"><span className="mono">{pct(c.similarity ?? 0)}</span><Meter value={c.similarity ?? 0} /></span>
                <span className="cell"><span className="mono">{c.matched_skills?.length ?? 0}/{result.skills.length}</span><Meter value={c.skill_overlap ?? 0} /></span>
                <span className="cell"><span className="mono">{pct(c.domain_prob ?? 0)}</span><Meter value={c.domain_prob ?? 0} /></span>
              </button>
            ))}
          </div>
          <p className="note-line">Score = 0,4 × similarité + 0,3 × compétences retrouvées + 0,3 × probabilité du domaine. Liste suggérée à un recruteur humain.</p>

          <div>
            <div className="at-kicker" style={{ marginBottom: 8 }}>Validation humaine</div>
            <div className="at-form rating">
              <div>
                <div className="at-field-label" style={{ marginBottom: 8 }}>Pertinence de la présélection</div>
                <div className="chips" role="group" aria-label="Note de 1 à 5">
                  {[1, 2, 3, 4, 5].map(n => <button key={n} className="at-chip" aria-pressed={rating === n} onClick={() => setRating(n)}>{n}</button>)}
                </div>
                <div className="at-field-help" style={{ marginTop: 8 }}>1 = hors sujet · 3 = utilisable avec réserves · 5 = parfaite</div>
              </div>
              <button className="at-btn at-btn-secondary" style={{ justifySelf: 'start' }} onClick={save} disabled={!rating}>Enregistrer l’évaluation</button>
            </div>
          </div>
        </section>
      )}
      {saved && <div className="toast-wrap"><span className="at-toast"><Icon name="ok" />Évaluation enregistrée</span></div>}
      <CvDrawer id={open} onClose={() => setOpen(null)} highlight={result?.ranking.find(c => c.id === open)?.matched_skills ?? []} />
    </div>
  )
}

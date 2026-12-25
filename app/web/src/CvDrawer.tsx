import { useEffect, useState } from 'react'
import { api } from './api'
import { Alert, Drawer, Meter, Pill, Spinner, fr, pct, Domain } from './ui'

type Detail = Awaited<ReturnType<typeof api.cv>>

/** Side panel: one anonymised resume, its predicted domain, skills and an optional local-LLM summary. */
export default function CvDrawer({ id, onClose, highlight = [] }: { id: string | null; onClose: () => void; highlight?: string[] }) {
  const [d, setD] = useState<Detail | null>(null)
  const [sum, setSum] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    setD(null); setSum(null); setErr(null)
    if (id) api.cv(id).then(setD).catch(e => setErr(String(e.message || e)))
  }, [id])

  const summarize = async () => {
    if (!id) return
    setBusy(true); setErr(null)
    try { setSum((await api.summary(id)).summary) } catch (e: any) { setErr(String(e.message || e)) } finally { setBusy(false) }
  }
  const hl = new Set(highlight.map(s => s.toLowerCase()))

  return (
    <Drawer open={!!id} onClose={onClose}>
      <div className="drawer-body">
        <div className="at-qpanel">
          <div className="row-between">
            <div className="at-kicker">CV anonymisé</div>
            <button className="at-btn at-btn-ghost" onClick={onClose}>Fermer</button>
          </div>
          <div className="q mono" style={{ fontFamily: 'var(--mono)', fontSize: '1.05rem' }}>{id}</div>
          {d && <div className="at-meta"><Domain d={d.predicted} /><Pill>{d.words} mots</Pill><Pill>{d.skills.length} compétences</Pill></div>}
        </div>

        {err && <Alert title="Chargement impossible">{err}</Alert>}
        {!d && !err && id && <Spinner label="Chargement du CV…" />}
        {d && (
          <>
            <section className="dr-sec">
              <div className="at-kicker">Domaine prédit</div>
              {d.probs.map(p => (
                <div className="prob-row" key={p.domain}><span>{fr(p.domain)}</span><Meter value={p.p} /><span className="mono">{pct(p.p)}</span></div>
              ))}
            </section>
            <section className="dr-sec">
              <div className="at-kicker">Compétences repérées</div>
              <div className="chips">{d.skills.map(s => <span key={s} className={`chip${hl.has(s.toLowerCase()) ? ' hit' : ''}`}>{s}</span>)}</div>
            </section>
            <section className="dr-sec">
              <div className="row-between"><div className="at-kicker">Résumé</div>
                <button className="at-btn at-btn-secondary" onClick={summarize} disabled={busy} aria-busy={busy}>{busy ? <><span className="at-spinner" />Génération…</> : sum ? 'Régénérer' : 'Générer le résumé'}</button></div>
              {busy && <Spinner label="Le modèle local rédige le résumé…" />}
              {sum && <p className="summary">{sum}</p>}
              {!sum && !busy && <span className="note-line">Deux phrases générées localement, sans donnée personnelle.</span>}
            </section>
            <section className="dr-sec">
              <div className="at-kicker">Texte intégral</div>
              <p className="cv-text">{d.text}</p>
            </section>
          </>
        )}
      </div>
    </Drawer>
  )
}

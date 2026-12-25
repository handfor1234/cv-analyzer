import { FormEvent, Fragment, useRef, useState } from 'react'
import { api, Card, useUsage } from '../api'
import CvDrawer from '../CvDrawer'
import { Pill, Spinner, fr, Domain } from '../ui'

type Msg = { role: 'user' | 'bot'; text: string; sources?: Card[]; ms?: number; error?: boolean }
const SUGGESTIONS = ['Which candidates have general ledger and reconciliation experience?', 'Who has Active Directory and server administration experience?', 'Which candidates have culinary management experience?', 'Which candidates handled recruitment and benefits administration?']

export default function Assistant() {
  useUsage('assistant')
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const end = useRef<HTMLDivElement>(null)

  const ask = async (question: string) => {
    if (!question.trim() || busy) return
    setMsgs(m => [...m, { role: 'user', text: question }]); setQ(''); setBusy(true)
    try {
      const r = await api.assistant(question)
      setMsgs(m => [...m, { role: 'bot', text: r.answer, sources: r.sources, ms: r.ms }])
    } catch (e: any) { setMsgs(m => [...m, { role: 'bot', text: 'La réponse n’a pas pu être générée : ' + String(e.message || e), error: true }]) }
    finally { setBusy(false); setTimeout(() => end.current?.scrollIntoView({ behavior: 'smooth' }), 50) }
  }
  const submit = (e: FormEvent) => { e.preventDefault(); ask(q) }

  const render = (text: string) =>
    text.split(/(\[CV \d+\])/g).map((p, i) => {
      const m = p.match(/^\[CV (\d+)\]$/)
      return m ? <button key={i} className="at-pill is-info cite" onClick={() => setOpen(m[1])}>CV {m[1]}</button> : <Fragment key={i}>{p}</Fragment>
    })

  return (
    <div className="page chatpage">
      <header className="page-head">
        <div className="at-kicker">Assistant</div>
        <h1>Poser une question, obtenir une réponse sourcée</h1>
        <p>L’assistant retrouve les CV pertinents dans la base vectorielle, puis répond uniquement à partir d’eux. Chaque référence ouvre le CV cité.</p>
      </header>
      <div className="chat">
        {msgs.length === 0 && (
          <div className="suggest">
            <div className="at-kicker">Questions suggérées</div>
            {SUGGESTIONS.map(s => <button key={s} onClick={() => ask(s)}>{s}</button>)}
          </div>
        )}
        {msgs.map((m, i) => m.role === 'user' ? (
          <div key={i} className="msg me"><div className="at-bubble is-me">{m.text}</div></div>
        ) : (
          <div key={i} className="msg">
            <span className="at-avatar" aria-hidden="true">CV</span>
            <div className="at-bubble">
              <p style={m.error ? { color: 'var(--bad)' } : undefined}>{render(m.text)}</p>
              {m.sources && (
                <div className="sources">
                  <div className="at-kicker">Sources consultées · {((m.ms ?? 0) / 1000).toFixed(1)} s</div>
                  {m.sources.map(s => (
                    <button key={s.id} className="source" onClick={() => setOpen(s.id)}>
                      <span className="at-pill">CV {s.id}</span><Domain d={s.predicted} /><span className="sn">{s.snippet}…</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
        {busy && <div className="msg"><span className="at-avatar" aria-hidden="true">CV</span><div className="at-bubble"><Spinner label="Recherche des CV et rédaction de la réponse…" /></div></div>}
        <div ref={end} />
      </div>
      <form className="askbar" onSubmit={submit}>
        <input className="at-input" value={q} onChange={e => setQ(e.target.value)} placeholder="Posez une question sur les CV (en anglais)…" aria-label="Question" />
        <button className="at-btn at-btn-lg" disabled={busy || !q.trim()} aria-busy={busy}>Envoyer</button>
      </form>
      <CvDrawer id={open} onClose={() => setOpen(null)} />
    </div>
  )
}

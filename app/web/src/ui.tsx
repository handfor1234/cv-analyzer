import { ReactNode, useEffect } from 'react'

export const DOMAIN_FR: Record<string, string> = {
  'INFORMATION-TECHNOLOGY': 'Informatique', ACCOUNTANT: 'Comptabilité', HR: 'Ressources humaines', CHEF: 'Cuisine', TEACHER: 'Enseignement',
  HEALTHCARE: 'Santé', CONSTRUCTION: 'Construction', AVIATION: 'Aviation', FITNESS: 'Sport et fitness',
}
export const fr = (d: string) => DOMAIN_FR[d] ?? d
export const pct = (x: number) => `${Math.round(x * 100)} %`
/** One number format everywhere: non-breaking space between thousands, e.g. 1 644. */
export const nf = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')

/** Domain label with a small dot, used wherever a profile is cited. */
export function Domain({ d }: { d: string }) {
  return <span className="dom"><i aria-hidden="true" />{fr(d)}</span>
}

/** Lucide icons (stroke 1.8), inline so they follow currentColor. */
const PATHS: Record<string, ReactNode> = {
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2m-7.07-15.07 1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" /></>,
  moon: <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />,
  ok: <><circle cx="12" cy="12" r="10" /><path d="m9 12 2 2 4-4" /></>,
  fail: <><circle cx="12" cy="12" r="10" /><path d="m15 9-6 6M9 9l6 6" /></>,
  run: <path d="M21 12a9 9 0 1 1-6.219-8.56" />,
  wait: <><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" /></>,
  alert: <><circle cx="12" cy="12" r="10" /><path d="M12 8v4M12 16h.01" /></>,
  inbox: <><path d="M22 12h-6l-2 3h-4l-2-3H2" /><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" /></>,
}
export function Icon({ name }: { name: keyof typeof PATHS | string }) {
  return <svg className="at-i" viewBox="0 0 24 24" aria-hidden="true">{PATHS[name]}</svg>
}

export function Kicker({ n, children }: { n?: string; children: ReactNode }) {
  return <div className="at-kicker">{n ? `${n} — ` : ''}{children}</div>
}

export function Pill({ children, tone }: { children: ReactNode; tone?: 'ok' | 'bad' | 'warn' | 'info' }) {
  return <span className={`at-pill${tone ? ` is-${tone}` : ''}`}>{children}</span>
}

export function Status({ kind, children }: { kind: 'ok' | 'fail' | 'run' | 'wait' | 'idle'; children: ReactNode }) {
  const icon = { ok: 'ok', fail: 'fail', run: 'run', wait: 'wait', idle: '' }[kind]
  return <span className={`at-status${kind !== 'idle' ? ` is-${kind}` : ''}`}>{icon && <Icon name={icon} />}{children}</span>
}

export function Meter({ value, label, tone }: { value: number; label?: string; tone?: 'ok' | 'warn' }) {
  return (
    <div className="meter" title={label ? `${label} : ${pct(value)}` : undefined}>
      <div className="meter-track"><div className={`meter-fill ${tone ?? ''}`} style={{ width: `${Math.max(2, Math.min(1, value) * 100)}%` }} /></div>
    </div>
  )
}

export function Drawer({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    if (open) window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [open, onClose])
  return (
    <>
      <div className={`scrim ${open ? 'on' : ''}`} onClick={onClose} />
      <aside className={`drawer ${open ? 'on' : ''}`} aria-hidden={!open} role="dialog" aria-label="Détail du CV">{children}</aside>
    </>
  )
}

export function Spinner({ label }: { label?: string }) {
  return <div className="spin-row"><span className="at-spinner" />{label && <span>{label}</span>}</div>
}

export function Empty({ title, hint, icon = 'inbox' }: { title: string; hint?: string; icon?: string }) {
  return <div className="at-empty"><Icon name={icon} /><h3>{title}</h3>{hint && <span>{hint}</span>}</div>
}

export function Alert({ title, children, kind = 'error' }: { title: string; children?: ReactNode; kind?: 'error' | 'success' }) {
  return <div className={`at-alert at-alert-${kind}`} role={kind === 'error' ? 'alert' : 'status'}><Icon name={kind === 'error' ? 'alert' : 'ok'} /><div><strong>{title}</strong>{children && <span className="at-muted">{children}</span>}</div></div>
}

export function Bars({ rows, format }: { rows: { label: string; value: number }[]; format?: (v: number) => string }) {
  const max = Math.max(1, ...rows.map(r => r.value))
  return (
    <div className="bars">
      {rows.map(r => (
        <div className="bar-row" key={r.label}>
          <span className="bar-label">{r.label}</span>
          <div className="bar-track"><div className={`bar-fill${r.value === max ? ' top' : ''}`} style={{ width: `${(r.value / max) * 100}%` }} /></div>
          <span className="bar-val">{format ? format(r.value) : r.value}</span>
        </div>
      ))}
    </div>
  )
}

export function Spark({ points }: { points: { day: string; n: number }[] }) {
  if (points.length < 2) return <Empty title="Pas assez de données" hint="Il faut au moins deux jours d’activité." />
  const W = 960, H = 280, P = 32, max = Math.max(...points.map(p => p.n))
  const x = (i: number) => P + (i / (points.length - 1)) * (W - 2 * P)
  const y = (v: number) => H - P - (v / max) * (H - 2 * P)
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.n).toFixed(1)}`).join(' ')
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="spark" role="img" aria-label="Événements par jour">
      {[0, 0.5, 1].map(t => <line key={t} x1={P} x2={W - P} y1={H - P - t * (H - 2 * P)} y2={H - P - t * (H - 2 * P)} className="grid" />)}
      <path d={`${line} L${x(points.length - 1)},${H - P} L${x(0)},${H - P} Z`} className="area" />
      <path d={line} className="line" />
      {points.map((p, i) => <circle key={p.day} cx={x(i)} cy={y(p.n)} r={i === points.length - 1 ? 5 : 3} className={i === points.length - 1 ? 'dot last' : 'dot'}><title>{`${p.day} : ${p.n}`}</title></circle>)}
      <text x={P} y={H - 4} className="axis">{points[0].day.slice(5)}</text>
      <text x={W - P} y={H - 4} textAnchor="end" className="axis">{points[points.length - 1].day.slice(5)}</text>
      <text x={P} y={12} className="axis">{max}</text>
    </svg>
  )
}

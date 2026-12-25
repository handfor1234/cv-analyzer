/** Hero drawing: the processing chain as a technical drawing (blueprint). Lines draw in once on load. */
type N = { x: number; y: number; w: number; t: string; s: string; end?: boolean }

const NODES: N[] = [
  { x: 175, y: 24, w: 190, t: 'CV bruts', s: '1 029 documents' },
  { x: 175, y: 100, w: 190, t: 'Nettoyage et racines', s: 'stop words · Porter' },
  { x: 175, y: 176, w: 190, t: 'Vecteurs', s: 'TF-IDF · Word2Vec' },
  { x: 40, y: 270, w: 190, t: 'Classifieur', s: 'Naive Bayes · 9 domaines' },
  { x: 310, y: 270, w: 190, t: 'Clusters', s: 'K-means · CAH' },
  { x: 175, y: 364, w: 190, t: 'Agent', s: 'outils · garde-fous' },
  { x: 175, y: 440, w: 190, t: 'Top 10 candidats', s: 'anonymes', end: true },
]
const H = 44
const EDGES = [
  'M270,68 V100', 'M270,144 V176', 'M270,220 V244 M135,244 H405 M135,244 V270 M405,244 V270',
  'M135,314 V338 H405 V314 M270,338 V364', 'M270,408 V440',
]

export default function Blueprint() {
  return (
    <svg className="bp" viewBox="0 0 540 560" role="img" aria-label="Plan de la chaîne de traitement : CV bruts, nettoyage, vecteurs, classifieur et clusters, agent, top 10 candidats">
      <defs>
        <marker id="bp-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L8,4 L0,8 z" className="bp-arrow" /></marker>
      </defs>

      {/* sheet frame with corner ticks */}
      <path pathLength={1} className="bp-line bp-frame" style={{ ['--d' as any]: 0 }} d="M4,4 H536 V556 H4 Z" />
      {[[4, 4], [536, 4], [4, 556], [536, 556]].map(([x, y], i) => <path key={i} className="bp-tick" d={`M${x - 8},${y} H${x + 8} M${x},${y - 8} V${y + 8}`} />)}

      {/* flow */}
      {EDGES.map((d, i) => <path key={i} pathLength={1} className="bp-line" style={{ ['--d' as any]: 3 + i }} d={d} markerEnd="url(#bp-arrow)" />)}

      {/* stations */}
      {NODES.map((n, i) => (
        <g key={n.t} className={`bp-node${n.end ? ' is-end' : ''}`} style={{ ['--d' as any]: 1 + i * 0.5 }}>
          <rect x={n.x} y={n.y} width={n.w} height={H} />
          <path className="bp-tick" d={`M${n.x - 6},${n.y} h6 M${n.x},${n.y - 6} v6 M${n.x + n.w + 6},${n.y + H} h-6 M${n.x + n.w},${n.y + H + 6} v-6`} />
          <text x={n.x + n.w / 2} y={n.y + 19} textAnchor="middle" className="bp-t">{n.t}</text>
          <text x={n.x + n.w / 2} y={n.y + 34} textAnchor="middle" className="bp-s">{n.s}</text>
        </g>
      ))}

      {/* dimension line: from the corpus to the shortlist */}
      <g className="bp-dim" style={{ ['--d' as any]: 6 }}>
        <path d="M20,24 V484 M14,24 H26 M14,484 H26" />
        <text transform="translate(12 254) rotate(-90)" textAnchor="middle">1 029 CV → 10 candidats</text>
      </g>

      {/* red callout on the result */}
      <g className="bp-call" style={{ ['--d' as any]: 6.5 }}>
        <path d="M365,462 H398" />
        <circle cx="398" cy="462" r="3" />
        <text x="406" y="466">résultat de l’agent</text>
      </g>

      {/* title block */}
      <g className="bp-title" style={{ ['--d' as any]: 7 }}>
        <rect x="290" y="506" width="236" height="42" />
        <path d="M290,527 H526 M396,527 V548" />
        <text x="298" y="521">Chaîne de traitement</text>
        <text x="298" y="541">CV Analyzer</text>
        <text x="404" y="541">Local · anonymisé</text>
      </g>
    </svg>
  )
}

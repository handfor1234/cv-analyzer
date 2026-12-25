import { Meta, useUsage } from '../api'
import { nf } from '../ui'
import Blueprint from '../Blueprint'
import Particles from '../Particles'

const MODULES = [
  { n: '01', href: '#/recherche', t: 'Recherche de CV', d: 'Requête libre, similarité TF-IDF et filtre par domaine prédit. Chaque CV s’ouvre avec ses compétences.', w: 2 },
  { n: '02', href: '#/agent', t: 'Agent de présélection', d: 'Une offre en entrée, un top 10 de candidats anonymes en sortie, et le journal de chaque appel d’outil.', w: 2 },
  { n: '03', href: '#/assistant', t: 'Assistant documentaire', d: 'Des questions en langage naturel. Chaque réponse cite les CV sur lesquels elle s’appuie.', w: 2 },
  { n: '04', href: '#/competences', t: 'Carte des compétences', d: 'Les compétences du corpus regroupées automatiquement en familles cohérentes.', w: 3 },
  { n: '05', href: '#/tableau-de-bord', t: 'Tableau de bord', d: 'Domaines recherchés, fonctionnalités utilisées et temps d’utilisation de la plateforme.', w: 3 },
]
const PRINCIPLES = [
  { t: 'Local par conception', d: 'Les CV, le classifieur et le modèle de langage restent sur la machine. Rien n’est envoyé à un service externe.' },
  { t: 'Anonymisé', d: 'Les CV sont identifiés par un numéro. Liens, e-mails et téléphones sont masqués à l’affichage.' },
  { t: 'L’humain décide', d: 'L’agent classe et explique ; la décision d’embauche reste celle du recruteur, qui note chaque présélection.' },
]
/** Real output of one agent run (offer « Comptable », 7 skills extracted), kept as a static preview. */
const SHORTLIST = [
  ['21338490', 100], ['25867805', 95], ['15906625', 94], ['23387174', 90], ['20624984', 90],
  ['14126433', 89], ['30384575', 88], ['28298773', 85], ['21763056', 81], ['23438112', 80],
] as const

function ShortlistPreview() {
  return (
    <figure className="hero-panel" aria-label="Exemple de top 10 produit par l’agent">
      <figcaption className="bar"><span>Offre : comptable</span><span>7 compétences · 10 candidats</span></figcaption>
      <ol className="sl">
        {SHORTLIST.map(([id, sim], i) => (
          <li key={id} style={{ ['--i' as any]: i }}>
            <span className="rk">{String(i + 1).padStart(2, '0')}</span>
            <span className="id">CV {id}</span>
            <span className="dom"><i aria-hidden="true" />Comptabilité</span>
            <span className="meter"><span className="meter-track"><span className="meter-fill" style={{ width: `${sim}%` }} /></span></span>
            <span className="sc">{sim} %</span>
          </li>
        ))}
      </ol>
      <div className="foot"><span>Similarité avec l’offre</span><span>exécution réelle, 48 s</span></div>
    </figure>
  )
}

export default function Overview({ meta }: { meta: Meta | null }) {
  useUsage('overview')
  return (
    <>
      <section className="hero">
        <Particles />
        <div className="hero-in">
          <div>
            <div className="at-kicker">Analyse de CV · NLP et agent local</div>
            <h1>Lire les CV comme un moteur lit un index</h1>
            <p className="lead">Recherche, classification par domaine, carte des compétences et agent de présélection. Tout s’exécute en local, sur des CV anonymisés.</p>
            <div className="hero-actions">
              <a className="at-btn at-btn-lg" href="#/agent">Lancer une présélection</a>
              <a className="at-btn at-btn-lg at-btn-secondary" href="#/recherche">Explorer les CV</a>
            </div>
            <div className="hero-stats">
              <div><div className="v">{meta ? nf(meta.resumes) : '–'}</div><div className="l">CV indexés</div></div>
              <div><div className="v">{meta?.domains.length ?? '–'}</div><div className="l">domaines</div></div>
              <div><div className="v">{meta ? nf(meta.skills) : '–'}</div><div className="l">compétences</div></div>
            </div>
          </div>
          <Blueprint />
        </div>
      </section>

      <section className="band preview-band">
        <div className="preview-grid">
          <div>
            <div className="at-kicker">Ce que produit l’agent</div>
            <h2>Un top 10 classé, avec ses scores</h2>
            <p className="lead-dark">À partir d’une offre d’emploi, l’agent extrait les compétences attendues, interroge le corpus et classe dix candidats anonymes. Chaque ligne s’ouvre sur le CV complet, et le journal d’exécution garde la trace de chaque appel d’outil.</p>
            <a className="at-btn at-btn-lg" href="#/agent">Essayer avec une offre</a>
          </div>
          <ShortlistPreview />
        </div>
      </section>

      <section className="band">
        <div className="at-kicker">Espaces de travail</div>
        <h2>Cinq outils, un seul corpus</h2>
        <div className="modules">
          {MODULES.map(m => (
            <a className={`module w${m.w}`} href={m.href} key={m.n}>
              <span className="no">{m.n}</span>
              <h3>{m.t}</h3>
              <p>{m.d}</p>
              <span className="go">Ouvrir <span aria-hidden="true">→</span></span>
            </a>
          ))}
        </div>
      </section>

      <section className="band principles-band">
        <div className="principles">
          {PRINCIPLES.map(p => <div key={p.t}><h3>{p.t}</h3><p>{p.d}</p></div>)}
        </div>
      </section>
    </>
  )
}

import { useEffect } from 'react'

export const session: string = (() => {
  let s = sessionStorage.getItem('sid')
  if (!s) { s = 'u' + Math.random().toString(36).slice(2, 10); sessionStorage.setItem('sid', s) }
  return s
})()

async function call<T>(url: string, body?: unknown): Promise<T> {
  const r = await fetch(url, body === undefined ? undefined : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...(body as object), session }) })
  if (!r.ok) throw new Error((await r.text()) || r.statusText)
  return r.json()
}

export type Card = { id: string; label: string; predicted: string; snippet: string; score?: number; matched_skills?: string[]; similarity?: number; skill_overlap?: number; domain_prob?: number }
export type Meta = { model: string; resumes: number; domains: string[]; counts: Record<string, number>; skills: number }
export type Journal = { step: number; kind: string; name: string; args: any; result: string; seconds: number }
export type AgentResult = { refused: boolean; message?: string; domain: string; skills: string[]; ranking: Card[]; tools_called: string[]; tool_choice_ok: number; seconds: number; journal: Journal[] }

export const api = {
  meta: () => call<Meta>('/api/meta'),
  search: (query: string, top_n = 10, domain?: string | null) => call<{ query_domain: string; query_probs: { domain: string; p: number }[]; ms: number; results: Card[] }>('/api/search', { query, top_n, domain }),
  cv: (id: string) => call<{ id: string; label: string; predicted: string; probs: { domain: string; p: number }[]; text: string; skills: string[]; words: number }>(`/api/cv/${id}?session=${session}`),
  summary: (id: string) => call<{ summary: string }>(`/api/cv/${id}/summary`, {}),
  agentRun: (offer: string) => call<{ job_id: string; refused: boolean; message?: string }>('/api/agent/run', { offer }),
  agentStatus: (id: string) => call<{ status: string; elapsed: number; journal: Journal[]; result: AgentResult | null; error?: string }>(`/api/agent/${id}`),
  assistant: (question: string) => call<{ answer: string; sources: Card[]; ms: number }>('/api/assistant', { question }),
  skills: () => call<{ k: number; clusters: Record<string, { domain: string; skills: string[] }> }>('/api/skills'),
  analytics: (source: string) => call<any>(`/api/analytics?source=${source}`),
  event: (feature: string, action: string, extra: Record<string, unknown> = {}) =>
    fetch('/api/events', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ session, feature, action, ...extra }) }).catch(() => {}),
}

/** Measures the time spent on a page and records it (web analytics). */
export function useUsage(feature: string) {
  useEffect(() => {
    let start = Date.now(), sent = false
    const flush = () => {
      if (sent) return
      sent = true
      const duration_ms = Date.now() - start
      if (duration_ms > 800) navigator.sendBeacon('/api/events', new Blob([JSON.stringify({ session, feature, action: 'page_view', duration_ms })], { type: 'application/json' }))
    }
    const vis = () => { if (document.hidden) flush(); else { start = Date.now(); sent = false } }
    document.addEventListener('visibilitychange', vis)
    window.addEventListener('pagehide', flush)
    return () => { document.removeEventListener('visibilitychange', vis); window.removeEventListener('pagehide', flush); flush() }
  }, [feature])
}

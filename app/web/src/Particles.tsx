import { useEffect, useRef } from 'react'

/** Drifting particles joined by faint links: each dot is a CV, the cursor pulls the nearest ones together. */
export default function Particles() {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const cv = ref.current
    if (!cv) return
    const ctx = cv.getContext('2d')
    if (!ctx) return
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    type P = { x: number; y: number; vx: number; vy: number; r: number; red: boolean }
    let W = 0, H = 0, dpr = 1, pts: P[] = []
    const mouse = { x: -9999, y: -9999 }
    const LINK = 120, PULL = 170

    const seed = () => {
      const n = Math.max(28, Math.min(84, Math.round((W * H) / 15000)))
      pts = Array.from({ length: n }, (_, i) => ({
        x: Math.random() * W, y: Math.random() * H,
        vx: (Math.random() - 0.5) * 0.28, vy: (Math.random() - 0.5) * 0.28,
        r: 0.9 + Math.random() * 1.1, red: i % 9 === 0,
      }))
    }
    const resize = () => {
      dpr = Math.min(devicePixelRatio || 1, 2)
      W = cv.clientWidth; H = cv.clientHeight
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      seed()
      if (still) draw()
    }

    const draw = () => {
      ctx.clearRect(0, 0, W, H)
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i]
        for (let j = i + 1; j < pts.length; j++) {
          const b = pts[j], dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy)
          if (d < LINK) {
            ctx.strokeStyle = a.red || b.red ? `rgba(204,18,48,${(1 - d / LINK) * 0.35})` : `rgba(170,180,192,${(1 - d / LINK) * 0.2})`
            ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke()
          }
        }
        const md = Math.hypot(a.x - mouse.x, a.y - mouse.y)
        if (md < PULL) {
          ctx.strokeStyle = `rgba(234,238,242,${(1 - md / PULL) * 0.45})`
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(mouse.x, mouse.y); ctx.stroke()
        }
      }
      for (const p of pts) {
        ctx.fillStyle = p.red ? '#cc1230' : 'rgba(234,238,242,0.75)'
        ctx.beginPath(); ctx.arc(p.x, p.y, p.red ? p.r + 0.6 : p.r, 0, Math.PI * 2); ctx.fill()
      }
    }

    let raf = 0, last = performance.now(), visible = true
    const step = (now: number) => {
      raf = requestAnimationFrame(step)
      if (!visible || document.hidden) { last = now; return }
      const k = Math.min((now - last) / 16.7, 3); last = now
      for (const p of pts) {
        const md = Math.hypot(p.x - mouse.x, p.y - mouse.y)
        if (md < PULL && md > 1) { p.vx += ((mouse.x - p.x) / md) * 0.004 * k; p.vy += ((mouse.y - p.y) / md) * 0.004 * k }
        p.vx *= 0.995; p.vy *= 0.995
        const sp = Math.hypot(p.vx, p.vy); if (sp > 0.6) { p.vx *= 0.6 / sp; p.vy *= 0.6 / sp }
        if (sp < 0.05) { p.vx += (Math.random() - 0.5) * 0.02; p.vy += (Math.random() - 0.5) * 0.02 }
        p.x += p.vx * k; p.y += p.vy * k
        if (p.x < -10) p.x = W + 10; else if (p.x > W + 10) p.x = -10
        if (p.y < -10) p.y = H + 10; else if (p.y > H + 10) p.y = -10
      }
      draw()
    }

    const onMove = (e: PointerEvent) => { const r = cv.getBoundingClientRect(); mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top }
    const onLeave = () => { mouse.x = mouse.y = -9999 }
    const ro = new ResizeObserver(resize); ro.observe(cv); resize()
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting }); io.observe(cv)
    if (!still) { raf = requestAnimationFrame(step); window.addEventListener('pointermove', onMove, { passive: true }); document.addEventListener('pointerleave', onLeave) }
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); window.removeEventListener('pointermove', onMove); document.removeEventListener('pointerleave', onLeave) }
  }, [])

  return <canvas ref={ref} className="particles" aria-hidden="true" />
}

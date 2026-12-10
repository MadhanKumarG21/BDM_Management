import { useEffect, useRef } from "react"

export function ConfettiBurst({ triggerKey }) {
  const canvasRef = useRef(null)

  useEffect(() => {
    if (!triggerKey) return
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return
    }

    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    const palette = getComputedStyle(document.documentElement)
    const colors = ["--brand-primary", "--brand-secondary", "--brand-accent", "--slate-muted"].map((token) =>
      palette.getPropertyValue(token).trim(),
    )

    canvas.width = window.innerWidth
    canvas.height = window.innerHeight

    const particles = Array.from({ length: 72 }, () => {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.4
      const speed = 6 + Math.random() * 10
      return {
        x: canvas.width * (0.35 + Math.random() * 0.3),
        y: canvas.height * 0.65,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 3,
        size: 6 + Math.random() * 6,
        color: colors[Math.floor(Math.random() * colors.length)],
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.2,
        life: 1,
      }
    })

    let rafId = 0
    const tick = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      let alive = false
      particles.forEach((p) => {
        p.x += p.vx
        p.y += p.vy
        p.vy += 0.32
        p.vx *= 0.99
        p.rotation += p.vRot
        p.life -= 0.015
        if (p.life > 0) {
          alive = true
          ctx.save()
          ctx.globalAlpha = Math.max(0, p.life)
          ctx.translate(p.x, p.y)
          ctx.rotate(p.rotation)
          ctx.fillStyle = p.color
          ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size * 0.55)
          ctx.restore()
        }
      })
      if (alive) {
        rafId = requestAnimationFrame(tick)
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height)
      }
    }

    rafId = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(rafId)
      ctx.clearRect(0, 0, canvas.width, canvas.height)
    }
  }, [triggerKey])

  if (!triggerKey) return null
  return <canvas ref={canvasRef} className="confetti-canvas" aria-hidden="true" />
}

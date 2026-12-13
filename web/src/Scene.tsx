import { useEffect, useRef } from 'react'
import { brush, skyline, terrace, train } from './art'
import { town } from './city'
import { actors, colors, portrait } from './sprites'
import type { Agent } from './api'

type Look = Agent['avatar']
export function Face({ avatar }: { avatar: Look }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => portrait(ref.current!.getContext('2d')!, colors(avatar.hair, avatar.coat)), [avatar])
  return <canvas ref={ref} width="24" height="20" className="face" />
}
type Point = { x: number; y: number }
export function Scene({
  home = false,
  avatar,
  target,
  move,
  working = false,
}: {
  home?: boolean
  avatar: Look
  target?: Point
  move?: (p: Point) => void
  working?: boolean
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const state = useRef({ avatar, target, working })
  state.current = { avatar, target, working }
  useEffect(() => {
    const canvas = ref.current!,
      c = canvas.getContext('2d')!
    const layer = () => {
      const el = document.createElement('canvas')
      el.width = 640
      el.height = 360
      return el
    }
    const bg = layer(),
      fg = layer(),
      b = bg.getContext('2d')!
    if (home) {
      skyline(b, true)
      train(b, 203)
      terrace(b)
    } else {
      town(b).backdrop()
      town(fg.getContext('2d')!).foreground()
    }
    let x = home ? 466 : 320,
      y = home ? 269 : 246,
      bx = x + (home ? 49 : 29),
      by = y - 4
    const { star, rect } = brush(c)
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    let frame = 0,
      last = -100
    function draw(t: number) {
      frame = requestAnimationFrame(draw)
      if (t - last < 40) return
      const dt = Math.min(100, t - last)
      last = t
      const { target, avatar, working } = state.current
      const dx = (target?.x ?? x) - x,
        dy = (target?.y ?? y) - y,
        dist = Math.hypot(dx, dy)
      const k = reduce ? 1 : Math.min(1, (dt * 0.27) / (dist || 1))
      x += dx * k
      y += dy * k
      bx += (x + (home ? 49 : working ? -31 : 29) - bx) * 0.3
      by += (y - 4 - by) * 0.3
      c.drawImage(bg, 0, 0)
      for (let i = 0; i < 10; i++) {
        if ((Math.floor(t / 500) + i) % 4 === 0) star(252 + i * 39, 19 + ((i * 13) % 56), '#f9dcff')
      }
      actors(c, colors(avatar.hair, avatar.coat), x, y, home ? 3 : 2, reduce ? 0 : t, dist > 2, bx, by)
      if (working) {
        rect(bx - 14, by - 13, 28, 16, '#120f33')
        rect(bx - 12, by - 11, 24, 12, '#3d3879')
        rect(bx - 9, by - 9, 11, 1, '#ffca61')
        rect(bx - 9, by - 6, reduce ? 12 : Math.floor(t / 90) % 19, 1, '#6effde')
        rect(bx - 16, by + 3, 32, 2, '#a098ec')
      }
      if (!home) c.drawImage(fg, 0, 0)
    }
    draw(0)
    return () => cancelAnimationFrame(frame)
  }, [home])
  return (
    <canvas
      width="640"
      height="360"
      ref={ref}
      className="scene"
      aria-label="子网之城夜景"
      onClick={(e) => {
        if (!move) return
        const r = e.currentTarget.getBoundingClientRect()
        const x = ((e.clientX - r.left) * 640) / r.width
        const y = ((e.clientY - r.top) * 360) / r.height
        if (y < 155) return
        move({
          x: Math.min(615, Math.max(25, x)),
          y: Math.max(Math.abs(x - 320) < 60 ? 195 : 251, Math.min(y, 338)),
        })
      }}
    />
  )
}

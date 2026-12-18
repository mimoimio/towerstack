const BLOCK_H = 1.15
const BASE_SIZE = 6
const COS30 = Math.cos(Math.PI / 6)
const SIN30 = Math.sin(Math.PI / 6)
const TAU = Math.PI * 2
const PERFECT_EPS = 0.28
const MIN_OVERLAP = 0.12
const ANCHOR_Y = 0.62

function poly(ctx, pts) {
  ctx.beginPath()
  ctx.moveTo(pts[0].x, pts[0].y)
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y)
  ctx.closePath()
}

export class TowerGame {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d', { alpha: true })
    this.onScore = callbacks.onScore
    this.onGameOver = callbacks.onGameOver
    this.onPerfect = callbacks.onPerfect

    this.width = 0
    this.height = 0
    this.dpr = 1
    this.scale = 40
    this.camera = { x: 0, y: 0, z: 0 }
    this.cameraTarget = { x: 0, y: 0, z: 0 }
    this.layers = []
    this.debris = []
    this.particles = []
    this.moving = null
    this.falling = null
    this.state = 'playing'
    this.score = 0
    this.combo = 0
    this.time = 0
    this.last = 0
    this.raf = 0
    this.overTimer = 0
    this.shake = 0

    this.loop = this.loop.bind(this)
    this.ro = new ResizeObserver(() => this.resize())
    this.ro.observe(canvas.parentElement || canvas)
    this.resize()
    this.reset()
  }

  start() {
    if (!this.raf) {
      this.last = performance.now()
      this.raf = requestAnimationFrame(this.loop)
    }
  }

  destroy() {
    cancelAnimationFrame(this.raf)
    this.raf = 0
    this.ro?.disconnect()
  }

  restart() {
    this.reset()
    this.last = performance.now()
  }

  reset() {
    this.layers = [{ x: 0, z: 0, w: BASE_SIZE, d: BASE_SIZE }]
    this.debris = []
    this.particles = []
    this.falling = null
    this.moving = null
    this.state = 'playing'
    this.score = 0
    this.combo = 0
    this.time = 0
    this.overTimer = 0
    this.shake = 0
    this.spawnMoving()
    this.camera = { ...this.cameraTarget }
    this.onScore?.(0, 0)
  }

  resize() {
    const parent = this.canvas.parentElement
    const rect = parent ? parent.getBoundingClientRect() : null
    let w = rect ? rect.width : window.innerWidth
    let h = rect ? rect.height : window.innerHeight
    if (!w || !h) {
      w = window.innerWidth
      h = window.innerHeight
    }

    this.width = w
    this.height = h
    this.dpr = Math.min(window.devicePixelRatio || 1, 2)
    this.canvas.width = Math.max(1, Math.round(w * this.dpr))
    this.canvas.height = Math.max(1, Math.round(h * this.dpr))
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    this.scale = Math.min(w / 16, h / 14, 58)
  }

  spawnMoving() {
    const prev = this.layers[this.layers.length - 1]
    const axis = this.layers.length % 2 === 1 ? 'x' : 'z'
    const size = axis === 'x' ? prev.w : prev.d
    const range = size * 1.05 + 0.8
    const origin = prev[axis]
    const start = origin - range

    this.moving = {
      x: axis === 'x' ? start : prev.x,
      z: axis === 'z' ? start : prev.z,
      w: prev.w,
      d: prev.d,
      axis,
      origin,
      range,
      dir: 1,
      speed: Math.min(5 + this.score * 0.17, 10.5),
      base: this.layers.length * BLOCK_H,
    }

    this.cameraTarget = {
      x: prev.x,
      z: prev.z,
      y: this.moving.base + BLOCK_H * 0.9,
    }
  }

  drop() {
    if (this.state !== 'playing' || !this.moving) return

    const prev = this.layers[this.layers.length - 1]
    const m = this.moving
    const axis = m.axis
    const sizeKey = axis === 'x' ? 'w' : 'd'
    const prevSize = prev[sizeKey]
    const prevCenter = prev[axis]
    const delta = m[axis] - prevCenter
    const overlap = prevSize - Math.abs(delta)

    if (overlap <= MIN_OVERLAP) {
      this.fail()
      return
    }

    const perfect = Math.abs(delta) <= PERFECT_EPS
    const layerIndex = this.layers.length
    const newSize = perfect ? prevSize : overlap
    const newCenter = perfect ? prevCenter : prevCenter + delta / 2

    if (!perfect) this.spawnDebris(m, prev, delta, axis, layerIndex)

    const placed = {
      x: axis === 'x' ? newCenter : prev.x,
      z: axis === 'z' ? newCenter : prev.z,
      w: axis === 'x' ? newSize : prev.w,
      d: axis === 'z' ? newSize : prev.d,
    }
    this.layers.push(placed)
    this.score++
    this.combo = perfect ? this.combo + 1 : 0

    if (perfect) this.spawnParticles(placed, this.layers.length * BLOCK_H)
    this.spawnMoving()

    this.onScore?.(this.score, this.combo)
    if (perfect) this.onPerfect?.(this.combo)
  }

  fail() {
    const m = this.moving
    if (!m) return

    this.state = 'falling'
    this.falling = {
      x: m.x,
      z: m.z,
      w: m.w,
      d: m.d,
      base: m.base,
      fall: 0,
      vy: 1.5,
      drift: 0,
      dir: m.dir,
      axis: m.axis,
      index: this.layers.length,
    }
    this.moving = null
    this.shake = 0.9
    this.overTimer = 0.9
  }

  spawnDebris(m, prev, delta, axis, index) {
    const prevCenter = prev[axis]
    const prevSize = axis === 'x' ? prev.w : prev.d
    const mSize = axis === 'x' ? m.w : m.d
    const mCenter = m[axis]
    const half = prevSize / 2

    let center
    let size
    if (delta > 0) {
      const from = prevCenter + half
      const to = mCenter + mSize / 2
      center = (from + to) / 2
      size = to - from
    } else {
      const from = mCenter - mSize / 2
      const to = prevCenter - half
      center = (from + to) / 2
      size = to - from
    }
    if (size <= 0.01) return

    this.debris.push({
      x: axis === 'x' ? center : prev.x,
      z: axis === 'z' ? center : prev.z,
      w: axis === 'x' ? size : prev.w,
      d: axis === 'z' ? size : prev.d,
      base: m.base,
      fall: 0,
      vy: 1,
      vx: axis === 'x' ? Math.sign(delta) * 1.4 : 0,
      vz: axis === 'z' ? Math.sign(delta) * 1.4 : 0,
      life: 1,
      index,
    })
  }

  spawnParticles(layer, topY) {
    const count = 14 + Math.min(this.combo, 4) * 4
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * TAU
      const speed = 1.8 + Math.random() * 4
      const ttl = 0.5 + Math.random() * 0.45
      this.particles.push({
        x: layer.x + (Math.random() - 0.5) * layer.w * 0.9,
        y: topY + 0.05,
        z: layer.z + (Math.random() - 0.5) * layer.d * 0.9,
        vx: Math.cos(angle) * speed,
        vz: Math.sin(angle) * speed,
        vy: 2.5 + Math.random() * 4,
        life: ttl,
        ttl,
        size: 1.6 + Math.random() * 2.2,
        color: i % 4 === 0 ? '#fde68a' : i % 4 === 1 ? '#5eead4' : '#ffffff',
      })
    }
  }

  project(x, y, z) {
    const { x: cx, y: cy, z: cz } = this.camera
    const s = this.scale
    return {
      x: this.width / 2 + ((x - cx) - (z - cz)) * COS30 * s,
      y:
        this.height * ANCHOR_Y -
        (y - cy) * s +
        ((x - cx) + (z - cz)) * SIN30 * s,
    }
  }

  loop(now) {
    const dt = Math.min((now - this.last) / 1000, 0.05)
    this.last = now
    this.update(dt)
    this.render()
    this.raf = requestAnimationFrame(this.loop)
  }

  update(dt) {
    this.time += dt
    this.shake = Math.max(0, this.shake - dt * 2.2)

    const k = 1 - Math.exp(-dt * 4.5)
    this.camera.x += (this.cameraTarget.x - this.camera.x) * k
    this.camera.y += (this.cameraTarget.y - this.camera.y) * k
    this.camera.z += (this.cameraTarget.z - this.camera.z) * k

    if (this.state === 'playing' && this.moving) {
      const m = this.moving
      m[m.axis] += m.dir * m.speed * dt
      if (m[m.axis] > m.origin + m.range) {
        m[m.axis] = m.origin + m.range
        m.dir = -1
      } else if (m[m.axis] < m.origin - m.range) {
        m[m.axis] = m.origin - m.range
        m.dir = 1
      }
    }

    for (const d of this.debris) {
      d.vy += 18 * dt
      d.fall += d.vy * dt
      d.x += d.vx * dt
      d.z += d.vz * dt
      d.life -= dt * 0.9
    }
    this.debris = this.debris.filter((d) => d.life > 0)

    if (this.falling) {
      const f = this.falling
      f.vy += 20 * dt
      f.fall += f.vy * dt
      f.drift += f.dir * 2.2 * dt
      if (f.fall > 40) this.falling = null
    }

    for (const p of this.particles) {
      p.vy -= 15 * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.z += p.vz * dt
      p.life -= dt
    }
    this.particles = this.particles.filter((p) => p.life > 0)

    if (this.state === 'falling') {
      this.overTimer -= dt
      if (this.overTimer <= 0) {
        this.state = 'over'
        this.onGameOver?.(this.score)
      }
    }
  }

  render() {
    const ctx = this.ctx
    if (!this.width || !this.height) return

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    ctx.clearRect(0, 0, this.width, this.height)
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'

    ctx.save()
    if (this.shake > 0.001) {
      ctx.translate(
        (Math.random() - 0.5) * this.shake * 12,
        (Math.random() - 0.5) * this.shake * 12,
      )
    }

    this.drawGround()

    for (let i = 0; i < this.layers.length; i++) {
      this.drawBlock(this.layers[i], i * BLOCK_H, i)
    }

    if (this.moving && this.state === 'playing') {
      this.drawGuide(this.moving)
      this.drawBlock(this.moving, this.moving.base, this.layers.length, {
        moving: true,
      })
    }

    for (const d of this.debris) {
      this.drawBlock(
        { x: d.x, z: d.z, w: d.w, d: d.d },
        d.base - d.fall,
        d.index,
        { alpha: Math.min(1, d.life * 1.5) },
      )
    }

    if (this.falling) {
      const f = this.falling
      this.drawBlock(
        {
          x: f.x + (f.axis === 'x' ? f.drift : 0),
          z: f.z + (f.axis === 'z' ? f.drift : 0),
          w: f.w,
          d: f.d,
        },
        f.base - f.fall,
        f.index,
      )
    }

    this.drawParticles()
    ctx.restore()
  }

  drawGround() {
    const p = this.project(0, 0, 0)
    if (p.y < -this.scale * 4 || p.y > this.height + this.scale * 6) return

    const ctx = this.ctx
    const r = this.scale * 6.5
    ctx.save()
    ctx.translate(p.x, p.y)
    ctx.scale(1, 0.4)
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r)
    g.addColorStop(0, 'rgba(2, 6, 15, 0.34)')
    g.addColorStop(1, 'rgba(2, 6, 15, 0)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(0, 0, r, 0, TAU)
    ctx.fill()
    ctx.restore()
  }

  drawGuide(m) {
    const y = m.base + 0.02
    const x0 = m.x - m.w / 2
    const x1 = m.x + m.w / 2
    const z0 = m.z - m.d / 2
    const z1 = m.z + m.d / 2
    const pts = [
      this.project(x0, y, z0),
      this.project(x1, y, z0),
      this.project(x1, y, z1),
      this.project(x0, y, z1),
    ]

    const ctx = this.ctx
    ctx.save()
    poly(ctx, pts)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.035)'
    ctx.fill()
    ctx.setLineDash([4, 6])
    ctx.lineWidth = 1.2
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)'
    ctx.stroke()
    ctx.restore()
  }

  drawBlock(layer, bottom, index, opts = {}) {
    const { alpha = 1, moving = false } = opts
    if (layer.w <= 0 || layer.d <= 0 || alpha <= 0.01) return

    const ctx = this.ctx
    const x0 = layer.x - layer.w / 2
    const x1 = layer.x + layer.w / 2
    const z0 = layer.z - layer.d / 2
    const z1 = layer.z + layer.d / 2
    const top = bottom + BLOCK_H

    const A = this.project(x0, top, z0)
    const B = this.project(x1, top, z0)
    const C = this.project(x1, top, z1)
    const D = this.project(x0, top, z1)
    const B2 = this.project(x1, bottom, z0)
    const C2 = this.project(x1, bottom, z1)
    const D2 = this.project(x0, bottom, z1)

    const hue = (194 + index * 7) % 360
    const sat = moving ? 76 : 66
    const topL = moving ? 72 : 64

    ctx.save()
    ctx.globalAlpha = alpha

    let g = ctx.createLinearGradient(B.x, B.y, B2.x, B2.y)
    g.addColorStop(0, `hsl(${hue}, ${sat - 4}%, ${topL - 12}%)`)
    g.addColorStop(1, `hsl(${hue}, ${sat - 10}%, ${topL - 24}%)`)
    poly(ctx, [B, C, C2, B2])
    ctx.fillStyle = g
    ctx.fill()

    g = ctx.createLinearGradient(D.x, D.y, D2.x, D2.y)
    g.addColorStop(0, `hsl(${hue}, ${sat - 8}%, ${topL - 21}%)`)
    g.addColorStop(1, `hsl(${hue}, ${sat - 14}%, ${topL - 32}%)`)
    poly(ctx, [D, C, C2, D2])
    ctx.fillStyle = g
    ctx.fill()

    g = ctx.createLinearGradient(A.x, A.y, C.x, C.y)
    g.addColorStop(0, `hsl(${hue}, ${sat}%, ${topL + 5}%)`)
    g.addColorStop(1, `hsl(${hue}, ${sat}%, ${topL - 5}%)`)
    if (moving) {
      ctx.shadowColor = `hsla(${hue}, 90%, 68%, 0.55)`
      ctx.shadowBlur = this.scale * 0.45
    }
    poly(ctx, [A, B, C, D])
    ctx.fillStyle = g
    ctx.fill()
    ctx.shadowBlur = 0

    ctx.lineWidth = 1
    ctx.strokeStyle = moving
      ? 'rgba(255, 255, 255, 0.38)'
      : 'rgba(6, 10, 22, 0.32)'
    poly(ctx, [B, C, C2, B2])
    ctx.stroke()
    poly(ctx, [D, C, C2, D2])
    ctx.stroke()
    poly(ctx, [A, B, C, D])
    ctx.stroke()

    ctx.restore()
  }

  drawParticles() {
    if (!this.particles.length) return
    const ctx = this.ctx
    ctx.save()
    for (const p of this.particles) {
      const alpha = Math.max(0, p.life / p.ttl)
      if (alpha <= 0) continue
      const s = this.project(p.x, p.y, p.z)
      ctx.globalAlpha = alpha
      ctx.fillStyle = p.color
      ctx.beginPath()
      ctx.arc(s.x, s.y, p.size * (0.6 + alpha * 0.6), 0, TAU)
      ctx.fill()
    }
    ctx.restore()
  }
}

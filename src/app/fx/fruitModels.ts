import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Kind } from './kinds'

/**
 * Frutas hechas con geometría sencilla y texturas pintadas en un canvas: nada que descargar.
 * Cada una mide más o menos una unidad. Geometrías y materiales se crean una vez y se reparten.
 */

const cache = new Map<string, unknown>()
function once<T>(key: string, make: () => T): T {
  if (!cache.has(key)) cache.set(key, make())
  return cache.get(key) as T
}

function paint(key: string, size: number, draw: (c: CanvasRenderingContext2D, s: number) => void) {
  return once('tex:' + key, () => {
    const cv = document.createElement('canvas')
    cv.width = cv.height = size
    draw(cv.getContext('2d')!, size)
    const t = new THREE.CanvasTexture(cv)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 4
    return t
  })
}

const mat = (key: string, o: THREE.MeshStandardMaterialParameters) => once('mat:' + key, () => new THREE.MeshStandardMaterial(o))
const phys = (key: string, o: THREE.MeshPhysicalMaterialParameters) => once('mat:' + key, () => new THREE.MeshPhysicalMaterial(o))

/** Rodaja de cítrico vista de frente: cáscara, piel blanca y gajos. */
function citrusFace(key: string, rind: string, pith: string, pulp: string, pulpDark: string, segs = 10) {
  return paint(key, 256, (c, s) => {
    const r = s / 2
    c.translate(r, r)
    c.fillStyle = rind
    c.beginPath(), c.arc(0, 0, r, 0, 7), c.fill()
    c.fillStyle = pith
    c.beginPath(), c.arc(0, 0, r * 0.9, 0, 7), c.fill()
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2 + 0.04
      const a1 = ((i + 1) / segs) * Math.PI * 2 - 0.04
      const g = c.createRadialGradient(0, 0, r * 0.1, 0, 0, r * 0.82)
      g.addColorStop(0, pulp)
      g.addColorStop(1, pulpDark)
      c.fillStyle = g
      c.beginPath()
      c.moveTo(Math.cos((a0 + a1) / 2) * r * 0.1, Math.sin((a0 + a1) / 2) * r * 0.1)
      c.arc(0, 0, r * 0.8, a0, a1)
      c.closePath()
      c.fill()
    }
    // Brillo de jugo
    c.globalAlpha = 0.25
    c.fillStyle = '#fff'
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * Math.PI * 2
      const d = r * (0.25 + Math.random() * 0.5)
      c.beginPath(), c.ellipse(Math.cos(a) * d, Math.sin(a) * d, 5, 2, a, 0, 7), c.fill()
    }
  })
}

/** Rodaja con semillas en corona (kiwi, pitaya). */
function seededFace(key: string, rind: string, flesh: string, edge: string, core: string, seed: string) {
  return paint(key, 256, (c, s) => {
    const r = s / 2
    c.translate(r, r)
    c.fillStyle = rind
    c.beginPath(), c.arc(0, 0, r, 0, 7), c.fill()
    const g = c.createRadialGradient(0, 0, r * 0.15, 0, 0, r * 0.94)
    g.addColorStop(0, flesh)
    g.addColorStop(1, edge)
    c.fillStyle = g
    c.beginPath(), c.arc(0, 0, r * 0.94, 0, 7), c.fill()
    c.fillStyle = core
    c.beginPath(), c.ellipse(0, 0, r * 0.2, r * 0.14, 0, 0, 7), c.fill()
    c.fillStyle = seed
    for (let i = 0; i < 70; i++) {
      const a = (i / 70) * Math.PI * 2 + Math.random() * 0.05
      const d = r * (0.28 + Math.random() * 0.12)
      c.beginPath(), c.ellipse(Math.cos(a) * d, Math.sin(a) * d, 4, 2.2, a, 0, 7), c.fill()
    }
  })
}

/** Cara de una tajada redonda: corteza, franja blanca y carne con pepitas. */
function melonFace(key: string, rind: string, band: string, flesh: string, seeds: boolean) {
  return paint(key, 256, (c, s) => {
    const r = s / 2
    c.translate(r, r)
    c.fillStyle = rind
    c.beginPath(), c.arc(0, 0, r, 0, 7), c.fill()
    c.fillStyle = band
    c.beginPath(), c.arc(0, 0, r * 0.9, 0, 7), c.fill()
    const g = c.createRadialGradient(0, 0, 0, 0, 0, r * 0.84)
    g.addColorStop(0, flesh)
    g.addColorStop(1, band)
    c.fillStyle = g
    c.beginPath(), c.arc(0, 0, r * 0.84, 0, 7), c.fill()
    if (seeds) {
      c.fillStyle = '#1a0d08'
      for (let i = 0; i < 26; i++) {
        const a = Math.random() * Math.PI * 2
        const d = r * (0.35 + Math.random() * 0.35)
        c.beginPath(), c.ellipse(Math.cos(a) * d, Math.sin(a) * d, 5, 3, a, 0, 7), c.fill()
      }
    }
  })
}

const dotted = (key: string, base: string, dot: string, n: number, rx = 3, ry = 5) =>
  paint(key, 256, (c, s) => {
    c.fillStyle = base
    c.fillRect(0, 0, s, s)
    c.fillStyle = dot
    for (let i = 0; i < n; i++) {
      const x = (i * 37.3) % s
      const y = ((i * 91.7) % s) * 0.95 + 4
      c.beginPath(), c.ellipse(x, y, rx, ry, 0, 0, 7), c.fill()
    }
  })

/**
 * Rodaja o tajada: la forma se dibuja en un cuadrado de 0 a 1 para que la textura de la cara encaje sola
 * (la extrusión usa las coordenadas como UV) y luego se lleva a su tamaño.
 */
function slice(key: string, face: THREE.Texture, rind: string, r = 0.55, h = 0.13, theta = Math.PI * 2) {
  const geo = once('geo:slice' + key, () => {
    const s = new THREE.Shape()
    if (theta >= Math.PI * 2) s.absarc(0.5, 0.5, 0.5, 0, Math.PI * 2, false)
    else {
      const a0 = Math.PI / 2 - theta / 2
      s.moveTo(0.5, 0.5)
      s.absarc(0.5, 0.5, 0.5, a0, a0 + theta, false)
      s.lineTo(0.5, 0.5)
    }
    const g = new THREE.ExtrudeGeometry(s, { depth: h / (2 * r), curveSegments: 48, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.015, bevelSegments: 2 })
    g.translate(-0.5, theta >= Math.PI * 2 ? -0.5 : -0.75, -h / (4 * r))
    g.scale(2 * r, 2 * r, 2 * r)
    return g
  })
  const faceMat = phys('face' + key, { map: face, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.3 })
  const rindMat = mat('rind' + key, { color: rind, roughness: 0.55 })
  // Grupo 0: las dos caras; grupo 1: el canto (la piel).
  return new THREE.Mesh(geo, [faceMat, rindMat])
}

function sphere(m: THREE.Material, r: number, sx = 1, sy = 1, sz = 1) {
  const g = new THREE.SphereGeometry(r, 32, 24)
  g.scale(sx, sy, sz)
  return new THREE.Mesh(g, m)
}

const leafMat = () => mat('leaf', { color: '#3fa34d', roughness: 0.5 })
const stemMat = () => mat('stem', { color: '#5b7a2a', roughness: 0.7 })

function strawberry() {
  const g = new THREE.Group()
  const pts: THREE.Vector2[] = []
  for (let i = 0; i <= 24; i++) {
    const t = i / 24
    // De la punta (abajo) a los hombros (arriba)
    const r = Math.sin(Math.pow(t, 0.75) * Math.PI * 0.62) * 0.48 * (1 - Math.pow(t, 8) * 0.55)
    pts.push(new THREE.Vector2(Math.max(r, 0.001), -0.55 + t * 1.0))
  }
  const body = new THREE.Mesh(
    new THREE.LatheGeometry(pts, 40),
    phys('strawberry', { map: dotted('seeds', '#e0233b', '#ffd86b', 140, 2.4, 3.6), roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.25 }),
  )
  g.add(body)
  for (let i = 0; i < 7; i++) {
    const leaf = new THREE.Mesh(once('geo:sleaf', () => {
      const lg = new THREE.ConeGeometry(0.1, 0.36, 6)
      lg.scale(1, 1, 0.3)
      return lg
    }), leafMat())
    const a = (i / 7) * Math.PI * 2
    leaf.position.set(Math.cos(a) * 0.14, 0.46, Math.sin(a) * 0.14)
    leaf.rotation.set(Math.sin(a) * 1.25, 0, -Math.cos(a) * 1.25)
    g.add(leaf)
  }
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.2, 8), stemMat())
  stem.position.y = 0.55
  g.add(stem)
  return g
}

function cherry() {
  const g = new THREE.Group()
  const red = phys('cherry', { color: '#b3001e', roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.1 })
  const a = sphere(red, 0.3, 1, 0.92, 1)
  a.position.set(-0.24, -0.25, 0)
  const b = sphere(red, 0.28, 1, 0.92, 1)
  b.position.set(0.26, -0.3, 0.05)
  g.add(a, b)
  for (const [x, y] of [[-0.24, -0.02], [0.26, -0.06]] as const) {
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(x, y, 0), new THREE.Vector3(x * 0.4, 0.35, 0), new THREE.Vector3(0.02, 0.55, 0))
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.025, 6), stemMat()))
  }
  const leaf = sphere(leafMat(), 0.16, 1.6, 0.25, 0.7)
  leaf.position.set(0.18, 0.55, 0)
  leaf.rotation.z = -0.5
  g.add(leaf)
  return g
}

/**
 * Frambuesa: unas 70 drupas (bolitas jugosas) sobre una cúpula, cada una mirando hacia fuera y de tamaño
 * algo distinto, con el hueco arriba donde iba el rabillo. Todo en una sola malla: una llamada de dibujo.
 */
function raspberry() {
  const geo = once('geo:raspberry', () => {
    const parts: THREE.BufferGeometry[] = []
    const n = 72
    const up = new THREE.Vector3(0, 0, 1)
    const p = new THREE.Vector3()
    const q = new THREE.Quaternion()
    let seed = 11
    const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
    for (let i = 0; i < n; i++) {
      // Espiral de Fibonacci; se deja libre el casquete de arriba (el hueco del receptáculo).
      const y = 0.82 - (i / (n - 1)) * 1.8
      const rad = Math.sqrt(Math.max(0, 1 - y * y))
      const a = i * 2.39996 + rnd() * 0.3
      p.set(Math.cos(a) * rad * 0.42, y * 0.48, Math.sin(a) * rad * 0.42)
      const nrm = new THREE.Vector3(p.x / 0.42 ** 2, p.y / 0.48 ** 2, p.z / 0.42 ** 2).normalize()
      const r = 0.085 + rnd() * 0.022
      const d = new THREE.SphereGeometry(r, 12, 9)
      d.scale(1, 1, 0.82)
      q.setFromUnitVectors(up, nrm)
      d.applyQuaternion(q)
      d.translate(p.x, p.y, p.z)
      parts.push(d)
    }
    const merged = mergeGeometries(parts)
    for (const g of parts) g.dispose()
    return merged
  })
  const m = phys('raspberry', {
    color: '#9e0f30', roughness: 0.3, clearcoat: 0.85, clearcoatRoughness: 0.22,
    sheen: 0.35, sheenColor: new THREE.Color('#ff8fae'), sheenRoughness: 0.5,
  })
  return new THREE.Mesh(geo, m)
}

function blueberry() {
  const g = new THREE.Group()
  const m = phys('blueberry', { color: '#2d3a8c', roughness: 0.55, sheen: 1, sheenColor: new THREE.Color('#9fb2ff'), sheenRoughness: 0.6 })
  g.add(sphere(m, 0.4, 1, 0.88, 1))
  const crown = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.035, 8, 5), mat('crown', { color: '#1c2150', roughness: 0.8 }))
  crown.rotation.x = Math.PI / 2
  crown.position.y = 0.34
  g.add(crown)
  return g
}

function grape() {
  const g = new THREE.Group()
  const m = phys('grape', { color: '#6b2a8f', roughness: 0.25, clearcoat: 0.8, sheen: 0.6, sheenColor: new THREE.Color('#d9b8ff') })
  const pos: [number, number, number][] = [[0, 0.25, 0], [-0.22, 0.05, 0.05], [0.22, 0.05, 0], [0, -0.15, 0.08], [-0.12, -0.35, 0], [0.13, -0.36, 0.04]]
  for (const [x, y, z] of pos) {
    const s = sphere(m, 0.2, 1, 1.12, 1)
    s.position.set(x, y, z)
    g.add(s)
  }
  return g
}

function peach() {
  const g = new THREE.Group()
  const tex = paint('peach', 256, (c, s) => {
    const gr = c.createLinearGradient(0, 0, s, 0)
    gr.addColorStop(0, '#ff9a6b')
    gr.addColorStop(0.5, '#ff5f6d')
    gr.addColorStop(1, '#ffb877')
    c.fillStyle = gr
    c.fillRect(0, 0, s, s)
  })
  g.add(sphere(phys('peach', { map: tex, roughness: 0.6, sheen: 1, sheenColor: new THREE.Color('#ffe0d0'), sheenRoughness: 0.5 }), 0.48, 1, 0.95, 0.96))
  const leaf = sphere(leafMat(), 0.2, 1.7, 0.2, 0.7)
  leaf.position.set(0.15, 0.48, 0)
  leaf.rotation.z = -0.5
  g.add(leaf)
  return g
}

function cube(color: string, key: string, size = 0.62, tex?: THREE.Texture) {
  const geo = once('geo:rbox' + size, () => new RoundedBoxGeometry(size, size, size, 4, size * 0.16))
  return new THREE.Mesh(geo, phys(key, { color: tex ? '#ffffff' : color, map: tex, roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.2 }))
}

function ice() {
  const geo = once('geo:ice', () => new RoundedBoxGeometry(0.6, 0.6, 0.6, 4, 0.1))
  return new THREE.Mesh(
    geo,
    phys('ice', { color: '#dff6ff', roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.62, clearcoat: 1, clearcoatRoughness: 0.05, depthWrite: false }),
  )
}

function mint() {
  const g = new THREE.Group()
  const shape = new THREE.Shape()
  shape.moveTo(0, -0.5)
  shape.bezierCurveTo(0.38, -0.25, 0.36, 0.3, 0, 0.5)
  shape.bezierCurveTo(-0.36, 0.3, -0.38, -0.25, 0, -0.5)
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 2 })
  const m = phys('mint', { color: '#2fbf71', roughness: 0.45, clearcoat: 0.4, side: THREE.DoubleSide })
  const a = new THREE.Mesh(geo, m)
  const b = new THREE.Mesh(geo, m)
  b.scale.setScalar(0.75)
  b.position.set(0.25, -0.15, -0.05)
  b.rotation.z = -0.8
  g.add(a, b)
  return g
}

function cotton() {
  const g = new THREE.Group()
  const m = mat('cotton', { color: '#ff9ad5', roughness: 1, emissive: '#ff6fc0', emissiveIntensity: 0.15 })
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4
    const s = sphere(m, 0.22 + (i % 3) * 0.04)
    s.position.set(Math.cos(a) * 0.25, Math.sin(i * 1.7) * 0.2, Math.sin(a) * 0.2)
    g.add(s)
  }
  return g
}

/** Media fruta abierta: piel fuera, pulpa dentro (coco, maracuyá). */
function half(outside: string, face: THREE.Texture, key: string) {
  const g = new THREE.Group()
  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.46, 32, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mat(key + 'out', { color: outside, roughness: 0.85, side: THREE.DoubleSide }))
  const cap = new THREE.Mesh(new THREE.CircleGeometry(0.46, 40), phys(key + 'in', { map: face, roughness: 0.4, clearcoat: 0.5 }))
  cap.rotation.x = -Math.PI / 2
  g.add(shell, cap)
  g.rotation.x = 0.9
  return g
}

const BUILD: Record<Kind, () => THREE.Object3D> = {
  strawberry,
  cherry,
  blueberry,
  grape,
  peach,
  mint,
  cotton,
  ice,
  raspberry,
  lemon: () => slice('lemon', citrusFace('lemon', '#f2d12a', '#fff6c8', '#fff27a', '#f5dc2e'), '#e8c61c'),
  lime: () => slice('lime', citrusFace('lime', '#4c9a2a', '#e8f7c6', '#c9ef7a', '#8fd13f'), '#3f8a22'),
  orange: () => slice('orange', citrusFace('orange', '#f07a12', '#ffe5c2', '#ffb04a', '#ff8a1c'), '#e06c0a'),
  guava: () => slice('guava', citrusFace('guava', '#8fcf4a', '#fff1e8', '#ff9db0', '#ff6f8f', 7), '#7ab83a'),
  kiwi: () => slice('kiwi', seededFace('kiwi', '#7a5a2e', '#d7f07a', '#7fc23a', '#fbfff0', '#1b120a'), '#6b4f28'),
  dragon: () => slice('dragon', seededFace('dragon', '#e0237f', '#fbf7f2', '#f2ece6', '#fbf7f2', '#14100e'), '#d11f72'),
  banana: () => slice('banana', paint('banana', 256, (c, s) => {
    const r = s / 2
    const gr = c.createRadialGradient(r, r, 0, r, r, r)
    gr.addColorStop(0, '#fff7d6'), gr.addColorStop(0.85, '#fbe9a8'), gr.addColorStop(1, '#f2d36a')
    c.fillStyle = gr
    c.fillRect(0, 0, s, s)
    c.strokeStyle = '#d9c38088'
    c.lineWidth = 3
    for (let i = 0; i < 3; i++) c.beginPath(), c.moveTo(r, r), c.lineTo(r + Math.cos((i / 3) * 6.28) * r * 0.25, r + Math.sin((i / 3) * 6.28) * r * 0.25), c.stroke()
  }), '#f5d64e', 0.45, 0.16),
  watermelon: () => slice('watermelon', melonFace('watermelon', '#2f7d32', '#e8ffd8', '#ff3d5a', true), '#2b6e2b', 0.62, 0.14, Math.PI * 0.6),
  melon: () => slice('melon', melonFace('melon', '#9bc45a', '#f3ffd6', '#ffa860', false), '#8ab04c', 0.6, 0.14, Math.PI * 0.55),
  mango: () => cube('#ffb627', 'mango'),
  pineapple: () => cube('#ffe066', 'pineapple', 0.56, dotted('pine', '#ffe066', '#f5c518', 60, 6, 2)),
  coconut: () => half('#6b4423', paint('coco', 256, (c, s) => {
    const r = s / 2
    c.fillStyle = '#5a3a1e', c.beginPath(), c.arc(r, r, r, 0, 7), c.fill()
    c.fillStyle = '#fffdf6', c.beginPath(), c.arc(r, r, r * 0.88, 0, 7), c.fill()
    c.fillStyle = '#f3efe4', c.beginPath(), c.arc(r, r, r * 0.6, 0, 7), c.fill()
  }), 'coco'),
  passion: () => half('#5b2350', paint('passion', 256, (c, s) => {
    const r = s / 2
    c.fillStyle = '#4a1c42', c.beginPath(), c.arc(r, r, r, 0, 7), c.fill()
    c.fillStyle = '#fff4c8', c.beginPath(), c.arc(r, r, r * 0.9, 0, 7), c.fill()
    c.fillStyle = '#ffb81f', c.beginPath(), c.arc(r, r, r * 0.8, 0, 7), c.fill()
    c.fillStyle = '#2a1608'
    for (let i = 0; i < 60; i++) {
      const a = Math.random() * 6.28
      const d = Math.random() * r * 0.72
      c.beginPath(), c.arc(r + Math.cos(a) * d, r + Math.sin(a) * d, 5, 0, 7), c.fill()
    }
  }), 'passion'),
}

export function buildFruit(kind: Kind): THREE.Object3D {
  const o = BUILD[kind]()
  o.traverse((m) => {
    if ((m as THREE.Mesh).isMesh) (m as THREE.Mesh).frustumCulled = false
  })
  return o
}

/** Suelta una fruta que sale de escena: sus geometrías propias, no las compartidas. */
export function release(o: THREE.Object3D) {
  // Las copias de un modelo GLB comparten malla con el original: se libera al cerrar la escena.
  if (o.userData.shared) return
  const shared = new Set(cache.values())
  o.traverse((m) => {
    const g = (m as THREE.Mesh).geometry
    if (g && !shared.has(g)) g.dispose()
  })
}

/** Libera lo que se creó en esta visita (al desmontar la escena). */
export function disposeAll() {
  for (const v of cache.values()) (v as { dispose?: () => void }).dispose?.()
  cache.clear()
}

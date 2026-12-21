import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { buildFruit, disposeAll, release } from './fruitModels'
import type { Kind } from './kinds'

type Sky = { k2: string; ksun: string; deep: string }

type Slot = {
  nx: number; ny: number; z: number; size: number; phase: number
  spin: THREE.Vector3; tilt: THREE.Euler
  holder: THREE.Group; obj: THREE.Object3D | null; kind: Kind | null; next: Kind
  scale: number; target: number; swapAt: number
  push: THREE.Vector2
}

/** Números «al azar» que salen siempre igual: el reparto de las frutas no cambia de una visita a otra. */
function rng(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
}

export function startScene(el: HTMLElement, kinds: Kind[], sky: Sky) {
  const coarse = matchMedia('(pointer: coarse)').matches
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: !coarse, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(devicePixelRatio, coarse ? 1.25 : 1.6))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  const canvas = renderer.domElement
  el.appendChild(canvas)

  const scene = new THREE.Scene()
  const pmrem = new THREE.PMREMGenerator(renderer)
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
  pmrem.dispose()
  scene.environment = env
  scene.environmentIntensity = 0.6

  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 60)
  const CAM_Z = 10
  camera.position.z = CAM_Z

  const hemi = new THREE.HemisphereLight(sky.k2, sky.deep, 1.1)
  const sun = new THREE.DirectionalLight(sky.ksun, 2.6)
  sun.position.set(4, 5, 6)
  const fill = new THREE.DirectionalLight('#ffffff', 0.5)
  fill.position.set(-5, -2, 4)
  scene.add(hemi, sun, fill)
  const want = { k2: new THREE.Color(sky.k2), ksun: new THREE.Color(sky.ksun), deep: new THREE.Color(sky.deep) }

  const world = new THREE.Group()
  scene.add(world)

  // Las frutas, repartidas por la pantalla a distintas distancias.
  const N = coarse ? 8 : 13
  const rand = rng(7)
  const slots: Slot[] = []
  // Donde van el logo y el nombre, precio y botón del sabor no se pone fruta: el texto se tiene que leer.
  const wide = el.clientWidth > el.clientHeight
  const busy = (nx: number, ny: number) =>
    wide ? (nx < -0.12 && ny < 0.2) || (nx < -0.3 && ny > 0.5) : ny < -0.22 || (nx < -0.1 && ny > 0.62)
  for (let i = 0; i < N; i++) {
    let nx = 0, ny = 0, z = 0
    for (let tries = 0; tries < 60; tries++) {
      nx = rand() * 2 - 1
      ny = rand() * 1.8 - 0.9
      z = -3.5 + rand() * 5.5
      if (!busy(nx, ny) && slots.every((s) => Math.hypot(s.nx - nx, (s.ny - ny) * 1.3) > 0.42)) break
    }
    const holder = new THREE.Group()
    world.add(holder)
    slots.push({
      nx, ny, z, size: 0.62 + rand() * 0.42, phase: rand() * 10,
      spin: new THREE.Vector3((rand() - 0.5) * 0.5, (rand() - 0.5) * 0.7, (rand() - 0.5) * 0.4),
      tilt: new THREE.Euler(rand() * 6, rand() * 6, rand() * 6),
      holder, obj: null, kind: null, next: kinds[(i * 7 + 3) % kinds.length],
      scale: 0, target: 0, swapAt: performance.now() + 250 + i * 70, push: new THREE.Vector2(),
    })
  }

  function setKinds(k: Kind[]) {
    const now = performance.now()
    slots.forEach((s, i) => {
      const n = k[(i * 7 + 3) % k.length]
      if (n === s.next && n === s.kind) return
      s.next = n
      s.swapAt = now + i * 45
    })
  }
  function setSky(s: Sky) {
    want.k2.set(s.k2)
    want.ksun.set(s.ksun)
    want.deep.set(s.deep)
  }

  // Ratón o dedo, en coordenadas de -1 a 1 sobre la portada.
  const ptr = new THREE.Vector2(9, 9)
  const look = new THREE.Vector2()
  const ZERO = new THREE.Vector2()
  let ptrUntil = 0
  const onMove = (e: PointerEvent) => {
    const r = el.getBoundingClientRect()
    ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1))
    ptrUntil = performance.now() + (e.pointerType === 'mouse' ? 1e9 : 1600)
  }
  addEventListener('pointermove', onMove, { passive: true })
  addEventListener('pointerdown', onMove, { passive: true })

  let w = 1, h = 1
  const ro = new ResizeObserver(() => {
    w = Math.max(1, el.clientWidth)
    h = Math.max(1, el.clientHeight)
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  })
  ro.observe(el)

  let visible = true
  const io = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting
    if (visible) loop()
  })
  io.observe(el)
  const onVis = () => !document.hidden && loop()
  document.addEventListener('visibilitychange', onVis)

  const tanHalf = Math.tan(THREE.MathUtils.degToRad(35 / 2))
  const v = new THREE.Vector3()
  let raf = 0
  let last = performance.now()
  let running = false

  function frame(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    const t = now / 1000

    hemi.color.lerp(want.k2, 0.04)
    hemi.groundColor.lerp(want.deep, 0.04)
    sun.color.lerp(want.ksun, 0.04)

    const ptrOn = now < ptrUntil
    look.lerp(ptrOn ? ptr : ZERO, 0.04)
    camera.position.x = look.x * 0.7
    camera.position.y = look.y * 0.45
    camera.lookAt(0, 0, 0)

    // Al bajar por la página las frutas suben más deprisa que el paisaje.
    const rise = Math.min(1.5, scrollY / Math.max(1, el.offsetHeight))
    world.position.y = rise * 5
    world.rotation.z = rise * 0.15

    const aspect = w / h
    const fit = THREE.MathUtils.clamp(aspect, 0.55, 1.15)

    for (const s of slots) {
      // Cambio de fruta: la que hay encoge, se cambia y la nueva crece.
      if (s.next !== s.kind && now >= s.swapAt) {
        if (s.obj && s.scale > 0.03) s.target = 0
        else {
          if (s.obj) s.holder.remove(s.obj), release(s.obj)
          s.obj = buildFruit(s.next)
          s.obj.rotation.copy(s.tilt)
          s.holder.add(s.obj)
          s.kind = s.next
          s.target = 1
        }
      }
      s.scale += (s.target - s.scale) * Math.min(1, dt * (s.target ? 5 : 9))

      const halfH = tanHalf * (CAM_Z - s.z)
      const bx = s.nx * halfH * aspect * 0.98
      const by = s.ny * halfH + Math.sin(t * 0.7 + s.phase) * 0.18

      // Se aparta del puntero.
      v.set(bx, by + world.position.y, s.z).project(camera)
      const dx = (v.x - ptr.x) * aspect
      const dy = v.y - ptr.y
      const d = Math.hypot(dx, dy)
      const R = 0.5
      const tx = ptrOn && d < R ? (dx / (d || 1)) * (R - d) * 2.2 : 0
      const ty = ptrOn && d < R ? (dy / (d || 1)) * (R - d) * 2.2 : 0
      s.push.x += (tx - s.push.x) * 0.07
      s.push.y += (ty - s.push.y) * 0.07

      s.holder.position.set(bx + s.push.x, by + s.push.y, s.z)
      s.holder.scale.setScalar(Math.max(0.0001, s.scale * s.size * fit))
      if (s.obj) {
        s.obj.rotation.x += s.spin.x * dt + s.push.y * dt * 0.8
        s.obj.rotation.y += s.spin.y * dt + s.push.x * dt * 0.8
        s.obj.rotation.z += s.spin.z * dt
      }
    }
    renderer.render(scene, camera)
  }

  function loop() {
    if (running) return
    running = true
    last = performance.now()
    const tick = (now: number) => {
      if (!visible || document.hidden) {
        running = false
        return
      }
      frame(now)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
  }
  loop()
  canvas.classList.add('on')

  return {
    setKinds,
    setSky,
    dispose() {
      cancelAnimationFrame(raf)
      running = false
      visible = false
      ro.disconnect()
      io.disconnect()
      removeEventListener('pointermove', onMove)
      removeEventListener('pointerdown', onMove)
      document.removeEventListener('visibilitychange', onVis)
      for (const s of slots) if (s.obj) release(s.obj)
      disposeAll()
      env.dispose()
      renderer.dispose()
      canvas.remove()
    },
  }
}

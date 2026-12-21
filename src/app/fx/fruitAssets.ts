import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { Kind } from './kinds'

/**
 * Frutas con modelo real: escaneos y modelos de BlendKit aligerados en Blender (tools/frutas/prep.py,
 * origen y licencia de cada uno en tools/frutas/picks.json). Cada GLB mide 1 unidad por su lado mayor
 * y se descarga solo si ese sabor sale en pantalla. Las que no están aquí se hacen en fruitModels.
 */
const MODELS = new Set<Kind>([
  'strawberry', 'banana', 'kiwi', 'lemon', 'lime', 'cherry', 'mango', 'pineapple', 'coconut', 'passion',
  'guava', 'watermelon', 'melon', 'peach', 'blueberry', 'orange', 'grape', 'dragon', 'ice',
])

export const hasModel = (k: Kind) => MODELS.has(k)

let loader: GLTFLoader | null = null
let gen = 0
const asked = new Map<Kind, Promise<void>>()
const ready = new Map<Kind, THREE.Object3D>()
const broken = new Set<Kind>()

/** Ajustes de material para que luzcan con la luz de la escena (y no pesen en el móvil). */
function tune(root: THREE.Object3D, kind: Kind, coarse: boolean) {
  root.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh) return
    m.frustumCulled = false
    const mats = Array.isArray(m.material) ? m.material : [m.material]
    mats.forEach((mat, i) => {
      const s = mat as THREE.MeshPhysicalMaterial
      for (const t of [s.map, s.normalMap, s.roughnessMap]) if (t) t.anisotropy = coarse ? 2 : 4
      s.envMapIntensity = 1
      // La lima del escaneo es verde pálido: con la luz cálida del atardecer se confundía con el limón.
      if (kind === 'lime' && s.map) s.color.set('#a9dd84')
      // El hielo de verdad (transmisión) obliga a pintar la escena dos veces: en el móvil, cristal simple.
      if (kind === 'ice' && coarse && s.transmission) {
        const glass = new THREE.MeshStandardMaterial({ color: '#dff4ff', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.55, depthWrite: false })
        if (Array.isArray(m.material)) m.material[i] = glass
        else m.material = glass
        s.dispose()
      }
    })
  })
}

/** Empieza a bajar el modelo de esa fruta (una vez). */
export function preload(kind: Kind, coarse: boolean) {
  if (!MODELS.has(kind) || asked.has(kind)) return
  loader ??= new GLTFLoader()
  const mine = gen
  asked.set(
    kind,
    loader
      .loadAsync(`/models/frutas/${kind}.glb`)
      .then((g) => {
        // Llegó tarde, con la escena ya cerrada: fuera.
        if (mine !== gen) return free(g.scene)
        tune(g.scene, kind, coarse)
        ready.set(kind, g.scene)
      })
      .catch(() => {
        if (mine === gen) broken.add(kind)
      }),
  )
}

function free(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh) return
    m.geometry.dispose()
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
      const s = mat as THREE.MeshStandardMaterial
      for (const t of [s.map, s.normalMap, s.roughnessMap, s.metalnessMap, s.aoMap]) t?.dispose()
      s.dispose()
    }
  })
}

/** Una copia lista para la escena (comparte malla y texturas con las demás), o null si aún no ha llegado. */
export function takeModel(kind: Kind): THREE.Object3D | null {
  const r = ready.get(kind)
  if (!r) return null
  const c = r.clone(true)
  c.userData.shared = true
  return c
}

/** No se pudo bajar (sin conexión, bloqueado…): toca la fruta dibujada. */
export const modelFailed = (k: Kind) => broken.has(k)

export function disposeModels() {
  gen++
  for (const r of ready.values()) free(r)
  ready.clear()
  asked.clear()
  broken.clear()
}

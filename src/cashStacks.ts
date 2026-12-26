import * as THREE from 'three'
import { CASH, GOLD, bundleMaterials, jitter } from './cashArt'
import { BUNDLE, LAYER_H } from './reveal'

const COLS = 2
const ROWS = 2
const PER_LAYER = COLS * ROWS
const FULL = 100
const FULL_HEIGHT = (FULL / PER_LAYER) * LAYER_H
const GAP = 0.04
const VIEW = new THREE.Vector3(0.5, 0.36, 0.85).normalize()

export interface Stack {
  /** One bundle per point, 0 to 100. */
  bundles: number
  gold: boolean
}

export interface StackImage {
  canvas: HTMLCanvasElement
  /** Where the middle of every stack's base sits, from the top of the image. */
  baseY: number
  release: () => void
}

/**
 * Renders a row of cash stacks with their centres `spacing` pixels apart, starting at `firstX`.
 * A faint box shows the height of a full score. Returns null where 3D is unavailable.
 */
export function renderStacks(stacks: Stack[], size: { width: number; height: number; firstX: number; spacing: number; scale: number }): StackImage | null {
  let renderer: THREE.WebGLRenderer
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true })
  } catch {
    return null
  }
  const { width, height, firstX, spacing, scale } = size
  renderer.setPixelRatio(1)
  renderer.setSize(width, height, false)
  // The same tone mapping as the game, so the greens and golds match.
  renderer.toneMapping = THREE.ACESFilmicToneMapping

  const scene = new THREE.Scene()
  const key = new THREE.DirectionalLight('#fff', 2.3)
  key.position.set(3, 9, 6)
  const fill = new THREE.DirectionalLight('#9fb8ff', 0.5)
  fill.position.set(-6, 3, 2)
  scene.add(new THREE.AmbientLight('#fff', 1.5), key, fill)

  const camera = new THREE.OrthographicCamera(-width / 2 / scale, width / 2 / scale, height / 2 / scale, -height / 2 / scale, 0.1, 200)
  const middle = new THREE.Vector3(0, FULL_HEIGHT / 2, 0)
  camera.position.copy(VIEW).multiplyScalar(60).add(middle)
  camera.lookAt(middle)
  camera.updateMatrixWorld()
  const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0)

  const box = new THREE.BoxGeometry(BUNDLE.w, BUNDLE.h, BUNDLE.d)
  const materials = bundleMaterials()
  const total = Math.max(1, stacks.reduce((n, s) => n + s.bundles, 0))
  const mesh = new THREE.InstancedMesh(box, materials, total)
  mesh.frustumCulled = false
  mesh.count = 0
  const ghostBox = new THREE.BoxGeometry(COLS * (BUNDLE.w + GAP), 1, ROWS * (BUNDLE.d + GAP))
  const ghostLook = new THREE.MeshBasicMaterial({ color: '#7f92c4', transparent: true, opacity: 0.13, depthWrite: false })

  const place = new THREE.Object3D()
  const colour = new THREE.Color()
  stacks.forEach(({ bundles, gold }, n) => {
    const origin = right.clone().multiplyScalar((firstX + n * spacing - width / 2) / scale)
    for (let i = 0; i < bundles; i++) {
      const col = i % COLS
      const row = Math.floor((i % PER_LAYER) / COLS)
      const seed = n * 101 + i
      place.position.set(
        origin.x + (col - (COLS - 1) / 2) * (BUNDLE.w + GAP) + jitter(seed, 2) * 0.03,
        Math.floor(i / PER_LAYER) * LAYER_H + BUNDLE.h / 2,
        origin.z + ((ROWS - 1) / 2 - row) * (BUNDLE.d + GAP) + jitter(seed, 3) * 0.02,
      )
      place.rotation.y = jitter(seed, 1) * 0.045
      place.updateMatrix()
      mesh.setMatrixAt(mesh.count, place.matrix)
      mesh.setColorAt(mesh.count, colour.copy(gold ? GOLD : CASH).multiplyScalar(1 + jitter(seed, 5) * 0.07))
      mesh.count++
    }
    const top = Math.ceil(bundles / PER_LAYER) * LAYER_H
    if (FULL_HEIGHT - top < 0.01) return
    const ghost = new THREE.Mesh(ghostBox, ghostLook)
    ghost.scale.y = FULL_HEIGHT - top
    ghost.position.set(origin.x, (FULL_HEIGHT + top) / 2, origin.z)
    scene.add(ghost)
  })
  scene.add(mesh)
  renderer.render(scene, camera)

  const base = new THREE.Vector3().project(camera)
  return {
    canvas: renderer.domElement,
    baseY: ((1 - base.y) / 2) * height,
    release() {
      for (const m of new Set(materials)) {
        m.map?.dispose()
        m.dispose()
      }
      box.dispose()
      ghostBox.dispose()
      ghostLook.dispose()
      mesh.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}

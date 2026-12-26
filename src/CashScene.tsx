import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { CASH, GOLD, bundleMaterials, floorShadow, jitter, noteFace } from './cashArt'
import { BOUNCE, BUNDLE, FALL, LAYER_H, MAX_GUESS, PER_LAYER, REACT, judge, pileHeight, slot, startTime, timeline } from './reveal'

export interface Drop {
  guess: number
  fee: number
  /** The buying club's colours, for the confetti. */
  colors: string[]
  /** Reduced motion: show the result with nothing moving. */
  still: boolean
}

interface Props {
  drop: Drop | null
  skipped: boolean
  /** Stop once the pile has landed, and only react when this is lifted. */
  held?: boolean
  tagRef: RefObject<HTMLDivElement | null>
  onDone: () => void
}

const RED = new THREE.Color('#ff4b45')
const WHITE = new THREE.Color('#ffffff')
const DIM = new THREE.Color('#5b6478')

const DROP_HEIGHT = 9
const SAG = 0.32
/** How far the pile slides left for a stamp, as a share of the width, and the space between them. */
const STAMP_ROOM = 0.145
const GAP_TO_STAMP = 0.35
/** Banknotes in the burst: a shower for spot on, a flurry for a near miss. */
const NOTES = 200
const NEAR_NOTES = 60
/** The burst outlives the reveal, so it is still raining as the score appears. */
const BURST = 2.3

const clamp01 = (n: number) => Math.min(1, Math.max(0, n))
const ease = (n: number) => 1 - (1 - clamp01(n)) ** 3

export function CashScene(props: Props) {
  return (
    <Canvas frameloop="demand" dpr={[1, 1.75]} camera={{ fov: 30, near: 0.5, far: 120 }} gl={{ antialias: true, alpha: true }}>
      <ambientLight intensity={1.5} />
      <directionalLight position={[3, 9, 6]} intensity={2.3} />
      <directionalLight position={[-6, 3, 2]} intensity={0.5} color="#9fb8ff" />
      <Pile {...props} />
    </Canvas>
  )
}

function Pile({ drop, skipped, held = false, tagRef, onDone }: Props) {
  const bundles = useRef<THREE.InstancedMesh>(null)
  const notes = useRef<THREE.InstancedMesh>(null)
  const startedAt = useRef<number | null>(null)
  const finished = useRef(false)
  const wasHeld = useRef(false)
  const confetti = useMemo(() => (drop ? [GOLD, GOLD, ...drop.colors.map((c) => new THREE.Color(c))] : []), [drop])
  const invalidate = useThree((s) => s.invalidate)

  const materials = useMemo(bundleMaterials, [])
  const noteTexture = useMemo(noteFace, [])
  const shadowTexture = useMemo(floorShadow, [])
  const scratch = useMemo(() => ({ o: new THREE.Object3D(), c: new THREE.Color(), v: new THREE.Vector3() }), [])

  useEffect(() => () => {
    new Set(materials).forEach((m) => { m.map?.dispose(); m.dispose() })
    noteTexture.dispose()
    shadowTexture.dispose()
  }, [materials, noteTexture, shadowTexture])

  useLayoutEffect(() => {
    startedAt.current = null
    finished.current = false
    invalidate()
  }, [drop, invalidate])

  useEffect(() => { invalidate() }, [skipped, held, invalidate])

  useFrame(({ camera, size }) => {
    const mesh = bundles.current!
    const burst = notes.current!
    const { o, c, v } = scratch

    if (!drop) {
      mesh.count = 0
      burst.count = 0
      if (tagRef.current) tagRef.current.style.opacity = '0'
      frameCamera(camera as THREE.PerspectiveCamera, size, 0)
      return
    }

    const now = performance.now() / 1000
    startedAt.current ??= now
    const { guess, fee } = drop
    const time = timeline(guess)
    // Skipping jumps the clock to the end, where a burst is still in the air.
    if (skipped) startedAt.current = Math.min(startedAt.current, now - time.end)
    // Letting go starts the reaction at once, however long the pile has been waiting.
    if (wasHeld.current && !held) startedAt.current = now - time.react
    wasHeld.current = held
    const running = drop.still ? Infinity : Math.max(now - startedAt.current, skipped ? time.end : 0)
    const elapsed = held ? Math.min(running, time.react) : running
    const t = Math.min(elapsed, time.end)
    const { kind, golden } = judge(guess, fee)
    const react = clamp01((t - time.react) / REACT)
    const total = Math.max(guess, fee)

    // Hold the camera on the guess until the reveal, so it never gives the fee away.
    const height = THREE.MathUtils.lerp(pileHeight(guess), pileHeight(total), ease(react * 1.8))
    // Slide the pile left to make room for the stamp.
    frameCamera(camera as THREE.PerspectiveCamera, size, height, golden ? STAMP_ROOM * ease(react * 5) : 0)

    const sag = kind === 'over' ? ease(react * 1.3) : 0
    const sagFloor = Math.floor(fee / PER_LAYER) * LAYER_H
    // Two pulses that settle on gold.
    const pulse = ease(react * 6) * (0.9 - 0.45 * Math.sin(react * Math.PI * 4) * (1 - react))

    mesh.count = total
    for (let i = 0; i < total; i++) {
      const [x, y, z] = slot(i)
      const since = t - startTime(i, guess, fee)
      const fall = since / FALL
      o.position.set(x, y, z)
      o.rotation.set(0, jitter(i, 1) * 0.035, 0)
      o.scale.setScalar(1)
      if (fall < 0) o.scale.setScalar(0)
      else if (fall < 1) {
        o.position.y += DROP_HEIGHT * (1 - fall * fall)
        const tumble = 1 - fall
        o.rotation.set(jitter(i, 2) * tumble, o.rotation.y + jitter(i, 3) * tumble, jitter(i, 4) * tumble)
      } else {
        const b = clamp01((since - FALL) / BOUNCE)
        o.position.y += 0.16 * 4 * b * (1 - b)
      }

      c.copy(CASH)
      if (i >= guess) c.copy(RED)
      else if (kind === 'over' && i >= fee) {
        const above = y - sagFloor
        o.position.y = sagFloor + above * (1 - SAG * sag)
        o.position.x *= 1 + 0.07 * sag
        o.position.z *= 1 + 0.05 * sag
        o.rotation.z -= Math.sign(x) * 0.09 * sag
        o.scale.y *= 1 - SAG * sag
        c.lerp(DIM, sag)
      } else if (kind === 'over') c.lerp(GOLD, pulse)
      else if (kind === 'exact') {
        c.lerp(GOLD, ease(react * 4))
        // White-hot for a moment, while the whole pile hops with the top layers going highest.
        c.lerp(WHITE, 0.7 * clamp01(1 - react * 4) * clamp01(react * 40))
        const hop = clamp01(react * 2.2)
        o.position.y += 4 * hop * (1 - hop) * (0.25 + y * 0.3)
      }
      // A touch of variation keeps neighbouring bundles apart.
      c.multiplyScalar(1 + jitter(i, 5) * 0.06)

      o.updateMatrix()
      mesh.setMatrixAt(i, o.matrix)
      mesh.setColorAt(i, c)
    }
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true

    const shower = kind === 'exact'
    const s = elapsed - time.react
    const flying = golden && s > 0 && s < BURST
    if (shower && s > 0 && s < 1) {
      // Two jolts: the impact and the chord.
      const jolt = Math.exp(-s * 9) + (s > 0.48 ? 0.7 * Math.exp(-(s - 0.48) * 9) : 0)
      camera.position.y += Math.sin(s * 70) * 0.16 * jolt
      camera.position.x += Math.cos(s * 55) * 0.1 * jolt
      camera.updateMatrixWorld()
    }
    burst.count = flying ? (shower ? NOTES : NEAR_NOTES) : 0
    if (flying) {
      for (let i = 0; i < burst.count; i++) {
        const angle = jitter(i, 6) * Math.PI
        const speed = (shower ? 4 : 2.5) * (0.4 + Math.abs(jitter(i, 7)))
        o.position.set(jitter(i, 11) * BUNDLE.w + Math.cos(angle) * speed * s, pileHeight(total) + ((shower ? 8 : 5) + 4 * jitter(i, 8)) * s - 4.6 * s * s, jitter(i, 12) * BUNDLE.w + Math.sin(angle) * speed * s)
        o.rotation.set(jitter(i, 9) * 3 + s * 9, angle, jitter(i, 10) * 3 + s * 5)
        o.scale.setScalar(1 - (s / BURST) ** 4)
        o.updateMatrix()
        burst.setMatrixAt(i, o.matrix)
        burst.setColorAt(i, shower ? confetti[i % confetti.length] : GOLD)
      }
      burst.instanceMatrix.needsUpdate = true
      if (burst.instanceColor) burst.instanceColor.needsUpdate = true
    }

    const tag = tagRef.current
    if (tag) {
      const from = pileHeight(Math.min(guess, fee))
      const middle = (from + pileHeight(total) * (kind === 'over' ? 1 - SAG * 0.5 : 1)) / 2
      v.set(BUNDLE.w + 0.3, middle, -1.6).project(camera)
      const px = Math.min(((v.x + 1) / 2) * size.width, size.width - tag.offsetWidth - 12)
      const py = ((1 - v.y) / 2) * size.height
      if (golden) {
        // A rubber stamp, slammed down in the space beside the pile.
        const slam = clamp01(react * 5)
        v.set(BUNDLE.w + GAP_TO_STAMP, height / 2, -1.9).project(camera)
        const edge = ((v.x + 1) / 2) * size.width
        const left = Math.min(edge, size.width - tag.offsetWidth - 14)
        const top = ((1 - v.y) / 2) * size.height
        tag.style.transform = `translate(${left}px, ${top}px) translateY(-50%) rotate(-5deg) scale(${1 + 2 * (1 - slam) ** 2})`
        tag.style.opacity = String(slam)
      } else {
        tag.style.transform = `translate(${px}px, ${py}px) translateY(-50%)`
        tag.style.opacity = String(clamp01((react - 0.45) * 5))
      }
    }

    if (elapsed < (held ? time.react : time.end) || flying) invalidate()
    if (t >= time.end && !finished.current) {
      finished.current = true
      onDone()
    }
  })

  return (
    <>
      <instancedMesh ref={bundles} args={[undefined, undefined, MAX_GUESS]} material={materials} frustumCulled={false}>
        <boxGeometry args={[BUNDLE.w, BUNDLE.h, BUNDLE.d]} />
      </instancedMesh>
      <instancedMesh ref={notes} args={[undefined, undefined, NOTES]} frustumCulled={false}>
        <planeGeometry args={[0.8, 0.37]} />
        <meshBasicMaterial map={noteTexture} side={THREE.DoubleSide} />
      </instancedMesh>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.01}>
        <planeGeometry args={[9, 9]} />
        <meshBasicMaterial map={shadowTexture} transparent depthWrite={false} />
      </mesh>
    </>
  )
}

/** `shift` moves the view left by that share of the width. */
function frameCamera(camera: THREE.PerspectiveCamera, size: { width: number; height: number }, pile: number, shift = 0) {
  const tall = Math.max(3.4, pile + 1.9)
  const wide = 7.2
  const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
  const distance = Math.max(tall / 2 / half, wide / 2 / (half * (size.width / size.height))) + 2.5
  const middle = tall / 2 - 0.75
  camera.position.set(0.5, 0.36, 0.85).normalize().multiplyScalar(distance)
  camera.position.y += middle
  camera.lookAt(0.35, middle, 0)
  if (shift > 0) camera.setViewOffset(size.width, size.height, shift * size.width, 0, size.width, size.height)
  else if (camera.view?.enabled) camera.clearViewOffset()
  camera.updateMatrixWorld()
}

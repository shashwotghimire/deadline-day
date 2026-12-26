import { renderStacks } from './cashStacks'
import { MAX_TOTAL, totalOf, type Result } from './daily'

const SIZE = 1080
const LAYERS = 10
const INK = '#131a2e'
const TEXT = '#f3f1e8'
const QUIET = '#aab4cc'
const SIGNAL = '#ffd42e'
const CASH = '#79c99a'
const EMPTY = '#263250'

/** Draws the result as an image: one stack of cash per player, with a bundle for every point. */
export async function drawShareCard(title: string, day: number, results: Result[], streak: number): Promise<Blob | null> {
  await Promise.all([500, 700].map((w) => document.fonts.load(`${w} 40px "Barlow Condensed"`))).catch(() => {})
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIZE
  const g = canvas.getContext('2d')
  if (!g) return null

  const write = (text: string, x: number, y: number, size: number, colour: string, align: CanvasTextAlign = 'left', weight = 700) => {
    g.font = `${weight} ${size}px "Barlow Condensed", "Arial Narrow", sans-serif`
    g.fillStyle = colour
    g.textAlign = align
    g.fillText(text, x, y)
    return g.measureText(text).width
  }

  g.fillStyle = INK
  g.fillRect(0, 0, SIZE, SIZE)
  g.fillStyle = SIGNAL
  g.fillRect(0, 0, SIZE, 130)
  write(title, 60, 90, 76, INK)
  write(`Deadline Day #${day}`, SIZE - 60, 88, 48, INK, 'right', 500)

  const width = write(String(totalOf(results)), 60, 370, 250, TEXT)
  write(`/${MAX_TOTAL}`, 72 + width, 370, 100, QUIET)
  if (streak > 1) {
    write(String(streak), SIZE - 60, 310, 130, SIGNAL, 'right')
    write('day streak', SIZE - 60, 368, 48, QUIET, 'right', 500)
  }

  const pile = 168
  const gap = (SIZE - 120 - pile * results.length) / (results.length - 1)
  const floor = 900
  const middle = (i: number) => 60 + pile / 2 + i * (pile + gap)
  const stacks = renderStacks(
    results.map((r) => ({ bundles: r.score, gold: r.kind === 'exact' })),
    { width: SIZE, height: 560, firstX: middle(0), spacing: pile + gap, scale: 47 },
  )
  if (stacks) {
    results.forEach((_, i) => {
      // A soft shadow under each stack.
      g.save()
      g.translate(middle(i), floor - 20)
      g.scale(1, 0.32)
      const shade = g.createRadialGradient(0, 0, 40, 0, 0, 125)
      shade.addColorStop(0, 'rgba(0,0,0,.6)')
      shade.addColorStop(1, 'rgba(0,0,0,0)')
      g.fillStyle = shade
      g.fillRect(-125, -125, 250, 250)
      g.restore()
    })
    g.drawImage(stacks.canvas, 0, floor - 24 - stacks.baseY)
    stacks.release()
  }
  results.forEach((r, i) => {
    if (!stacks) drawFlatPile(g, middle(i) - pile / 2, floor, pile, r)
    write(String(r.score), middle(i), floor + 88, 84, r.kind === 'exact' ? SIGNAL : TEXT, 'center')
  })
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
}

/** For the rare browser without 3D. */
function drawFlatPile(g: CanvasRenderingContext2D, x: number, floor: number, width: number, r: Result) {
  for (let layer = 0; layer < LAYERS; layer++) {
    const filled = layer < Math.round((r.score / 100) * LAYERS)
    g.fillStyle = !filled ? EMPTY : r.kind === 'exact' ? SIGNAL : CASH
    g.fillRect(x, floor - (layer + 1) * 39, width, 33)
  }
}

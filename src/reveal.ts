/** Pure rules and timing for a round. One bundle is €1m. */

export const MIN_GUESS = 1
export const MAX_GUESS = 250

/** How many doublings (or halvings) away from the fee a guess scores zero. */
const ZERO_AT_DOUBLINGS = 2
/** What a near miss is called, by how far out it was as a percentage of the fee. These also earn the gold burst. */
export const NEAR_MISSES = [
  { within: 3, message: 'Hit the post!' },
  { within: 5, message: 'Inches away!' },
  { within: 8, message: 'Just wide!' },
  { within: 12, message: 'Good effort!' },
  { within: 15, message: 'In the box!' },
]

function nearMiss(gap: number, fee: number): string | null {
  const band = NEAR_MISSES.find(({ within }) => gap * 100 <= within * fee)
  // €1m is the smallest miss there is, so it always counts, even when that is a big share of a tiny fee.
  return band?.message ?? (gap === 1 ? NEAR_MISSES.at(-1)!.message : null)
}

export type Kind = 'under' | 'over' | 'exact'

export interface Outcome {
  kind: Kind
  /** Absolute gap in €m. */
  gap: number
  /** Spot on or a near miss: gets the chime and the burst. */
  golden: boolean
  /** The stamp to show, for anything golden. */
  message: string | null
  score: number
}

export function scoreGuess(guess: number, fee: number): number {
  const doublings = Math.abs(Math.log2(guess / fee))
  return Math.max(0, Math.round(100 * (1 - doublings / ZERO_AT_DOUBLINGS)))
}

export function judge(guess: number, fee: number): Outcome {
  const gap = Math.abs(guess - fee)
  // A guess of 0 means the clock ran out, which is never a near miss.
  const message = guess === 0 ? null : gap === 0 ? 'Spot on!' : nearMiss(gap, fee)
  return {
    kind: guess < fee ? 'under' : guess > fee ? 'over' : 'exact',
    gap,
    golden: message !== null,
    message,
    score: scoreGuess(guess, fee),
  }
}

// Seconds. Every pile drops in the same time, whatever its size.
export const FALL = 0.4
export const BOUNCE = 0.15
export const PAUSE = 0.5
export const REACT = 0.95
const DROP_SPREAD = 0.8
const MISSING_SPREAD = REACT - FALL - BOUNCE

/** When the guess has settled, when the feedback starts, and when all is still. */
export function timeline(guess: number) {
  const settled = startTime(guess - 1, guess) + FALL + BOUNCE
  const react = settled + PAUSE
  return { settled, react, end: react + REACT }
}

/** When bundle `i` starts to fall. Bundles past the guess are the missing ones. */
export function startTime(i: number, guess: number, fee = guess): number {
  if (i < guess) return spread(i, guess, Math.min(DROP_SPREAD, guess * 0.08))
  const missing = fee - guess
  return timeline(guess).react + spread(i - guess, missing, Math.min(MISSING_SPREAD, missing * 0.08))
}

function spread(i: number, count: number, seconds: number) {
  return count > 1 ? (i / (count - 1)) * seconds : 0
}

export const BUNDLE = { w: 1.6, h: 0.32, d: 0.74 }
export const PER_LAYER = 10
const COLS = 2
const ROWS = PER_LAYER / COLS
const GAP = 0.04
export const LAYER_H = BUNDLE.h + 0.012

/** Resting centre of bundle `i`: ten to a layer, filled from the floor up. */
export function slot(i: number): [x: number, y: number, z: number] {
  const inLayer = i % PER_LAYER
  const col = inLayer % COLS
  const row = Math.floor(inLayer / COLS)
  return [
    (col - (COLS - 1) / 2) * (BUNDLE.w + GAP),
    Math.floor(i / PER_LAYER) * LAYER_H + BUNDLE.h / 2,
    ((ROWS - 1) / 2 - row) * (BUNDLE.d + GAP),
  ]
}

export function pileHeight(bundles: number): number {
  return Math.ceil(bundles / PER_LAYER) * LAYER_H
}

/** The slider is logarithmic, so €5m to €10m gets as much room as €50m to €100m. */
export function sliderToGuess(p: number): number {
  const raw = MIN_GUESS * (MAX_GUESS / MIN_GUESS) ** p
  return clampGuess(raw >= 100 ? Math.round(raw / 5) * 5 : raw)
}

export function guessToSlider(guess: number): number {
  return Math.log(guess / MIN_GUESS) / Math.log(MAX_GUESS / MIN_GUESS)
}

export function clampGuess(n: number): number {
  return Math.min(MAX_GUESS, Math.max(MIN_GUESS, Math.round(n) || MIN_GUESS))
}

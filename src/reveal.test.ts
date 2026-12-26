import { describe, expect, it } from 'vitest'
import transfers from '../data/transfers.json'
import clubs from '../data/clubs.json'
import { FALL, BOUNCE, MAX_GUESS, clampGuess, guessToSlider, judge, scoreGuess, sliderToGuess, slot, startTime, timeline } from './reveal'

describe('score', () => {
  it.each([[40, 100], [35, 90], [50, 84], [30, 79], [20, 50], [80, 50], [10, 0], [160, 0], [1, 0]])(
    '€%im for a €40m fee scores %i', (guess, score) => expect(scoreGuess(guess, 40)).toBe(score))
})

describe('judge', () => {
  it('names each result and its gap', () => {
    expect(judge(20, 40)).toMatchObject({ kind: 'under', gap: 20, golden: false })
    expect(judge(60, 40)).toMatchObject({ kind: 'over', gap: 20, golden: false })
    expect(judge(40, 40)).toMatchObject({ kind: 'exact', gap: 0, golden: true })
  })
  it.each([
    [40, 1, 'Hit the post!'], [40, 2, 'Inches away!'], [40, 3, 'Just wide!'], [40, 4, 'Good effort!'], [40, 6, 'In the box!'], [40, 7, null],
    [222, 6, 'Hit the post!'], [222, 8, 'Inches away!'], [222, 33, 'In the box!'], [222, 34, null],
    [10, 1, 'Good effort!'], [10, 2, null],
    [4, 1, 'In the box!'], [4, 2, null], [4, 5, null],
  ])('for a €%im fee, €%im out says %s', (fee, gap, message) => {
    for (const bid of [fee - gap, fee + gap]) {
      if (bid < 1) continue
      expect(judge(bid, fee)).toMatchObject({ message, golden: message !== null })
    }
  })
  it('only celebrates bids that score well, bar €1m misses', () => {
    for (const { feeEurM: fee } of transfers)
      for (let bid = 1; bid <= MAX_GUESS; bid++) {
        const { golden, gap, score } = judge(bid, fee)
        if (golden && gap > 1) expect(score, `€${bid}m for €${fee}m`).toBeGreaterThanOrEqual(85)
      }
  })
  it('never calls a time-out a near miss, even for a tiny fee', () => {
    expect(judge(0, 4)).toMatchObject({ golden: false, message: null, score: 0 })
  })
  it('scores a time-out with no guess as zero, all of it missing', () => {
    expect(judge(0, 40)).toMatchObject({ kind: 'under', gap: 40, golden: false, score: 0 })
    expect(startTime(39, 0, 40) + FALL + BOUNCE).toBeLessThanOrEqual(timeline(0).end + 1e-9)
  })
})

describe('timing', () => {
  it('finishes every reveal in under 3 seconds, with every bundle landed', () => {
    for (const { feeEurM: fee } of transfers)
      for (let guess = 1; guess <= MAX_GUESS; guess++) {
        const { end } = timeline(guess)
        expect(end).toBeLessThan(3)
        const last = Math.max(guess, fee) - 1
        expect(startTime(last, guess, fee) + FALL + BOUNCE).toBeLessThanOrEqual(end + 1e-9)
      }
  })
})

describe('pile', () => {
  it('gives every bundle its own slot, bottom up', () => {
    const slots = Array.from({ length: MAX_GUESS }, (_, i) => slot(i))
    expect(new Set(slots.map(String)).size).toBe(MAX_GUESS)
    slots.reduce((a, b) => (expect(b[1]).toBeGreaterThanOrEqual(a[1]), b))
  })
})

describe('input', () => {
  it('covers the range and rejects junk', () => {
    expect(sliderToGuess(0)).toBe(1)
    expect(sliderToGuess(1)).toBe(MAX_GUESS)
    expect(sliderToGuess(guessToSlider(37))).toBe(37)
    expect([clampGuess(NaN), clampGuess(-4), clampGuess(999)]).toEqual([1, 1, MAX_GUESS])
  })
})

describe('data', () => {
  it('has unique IDs, sourced fees and a photo file for every transfer', () => {
    const files = Object.keys(import.meta.glob('../public/players/*')).map((f) => f.replace('../public', ''))
    expect(new Set(transfers.map((t) => t.id)).size).toBe(transfers.length)
    for (const t of transfers) {
      expect(files, t.id).toContain(t.photo.file)
      expect(Math.floor(t.reportedFeeEurM + 0.5), t.id).toBe(t.feeEurM)
      expect(t.feeSource, t.id).toMatch(/^https:\/\/en\.wikipedia\.org\/.*oldid=\d+$/)
      expect(t.age, t.id).toBeGreaterThanOrEqual(16)
      expect(t.from, t.id).not.toBe(t.to)
    }
  })
  it('has known clubs, guessable fees and photo credits', () => {
    for (const t of transfers) {
      expect(clubs).toHaveProperty(t.from)
      expect(clubs).toHaveProperty(t.to)
      expect(clampGuess(t.feeEurM)).toBe(t.feeEurM)
      expect(t.photo.author && t.photo.licence && t.photo.source).toBeTruthy()
    }
  })
})

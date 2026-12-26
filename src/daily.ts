/** The daily rules: which five, what is saved, streaks and the share text. */
import sets from '../data/daily.json'
import transfers from '../data/transfers.json'
import { judge, type Kind } from './reveal'

export const PLAYERS = 5
export const MAX_TOTAL = PLAYERS * 100
/** Day 1 of the game, as a local calendar date. */
const FIRST_DAY = Date.UTC(2026, 11, 26)
const DAY_MS = 86_400_000

export type Transfer = (typeof transfers)[number]

/** Days count from 1 and change at the player's own midnight. */
export function dayNumber(now: Date): number {
  return Math.floor((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - FIRST_DAY) / DAY_MS) + 1
}

export function msToMidnight(now: Date): number {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime()
}

/** Everyone gets the same five on the same date. Sets repeat once the list runs out, so append new ones to daily.json. */
export function playersFor(day: number): Transfer[] {
  const index = (((day - 1) % sets.length) + sets.length) % sets.length
  return sets[index].map((id) => transfers.find((t) => t.id === id)!)
}

export interface Save {
  day: number
  /** Bids so far in €m; 0 means the clock ran out with nothing chosen. */
  bids: number[]
  /** When the open round ends (epoch ms). Kept so a refresh does not reset the clock. */
  deadline: number | null
  streak: number
  best: number
  /** Last day finished. */
  last: number | null
}

export function restore(raw: string | null, day: number): Save {
  const fresh: Save = { day, bids: [], deadline: null, streak: 0, best: 0, last: null }
  try {
    const old = JSON.parse(raw ?? 'null') as Partial<Save> | null
    if (!old || typeof old !== 'object') return fresh
    const count = (n: unknown) => (Number.isInteger(n) && (n as number) > 0 ? (n as number) : 0)
    const kept = { ...fresh, streak: count(old.streak), best: count(old.best), last: count(old.last) || null }
    const valid = old.day === day && Array.isArray(old.bids) && old.bids.length <= PLAYERS && old.bids.every((b) => Number.isInteger(b) && b >= 0)
    return valid ? { ...kept, bids: old.bids!, deadline: typeof old.deadline === 'number' ? old.deadline : null } : kept
  } catch {
    return fresh
  }
}

export const isFinished = (save: Save) => save.bids.length >= PLAYERS

export function addBid(save: Save, bid: number): Save {
  if (isFinished(save)) return save
  const next = { ...save, bids: [...save.bids, bid], deadline: null }
  if (!isFinished(next)) return next
  const streak = save.last === save.day - 1 ? save.streak + 1 : 1
  return { ...next, streak, best: Math.max(save.best, streak), last: save.day }
}

/** Development only: clears a finished day, undoing its streak credit so a replay earns it back. */
export function replayDay(save: Save): Save {
  const cleared = { ...save, bids: [], deadline: null }
  if (save.last !== save.day) return cleared
  const streak = save.streak - 1
  return { ...cleared, streak, last: streak > 0 ? save.day - 1 : null }
}

/** A streak survives until a whole day is missed. */
export function liveStreak(save: Save): number {
  return save.last !== null && save.last >= save.day - 1 ? save.streak : 0
}

export interface Result {
  score: number
  kind: Kind
}

export function resultsOf(save: Save): Result[] {
  const players = playersFor(save.day)
  return save.bids.map((bid, i) => {
    const { score, kind } = judge(bid, players[i].feeEurM)
    return { score, kind }
  })
}

export const totalOf = (results: Result[]) => results.reduce((sum, r) => sum + r.score, 0)

/** Scores only. A score plus the size of the miss would give the fee away. */
export function shareText(day: number, results: Result[], streak: number, url?: string): string {
  return [
    `Deadline Day #${day}: ${totalOf(results)}/${MAX_TOTAL}`,
    ...results.map((r, i) => `${i + 1}. ${r.score}`),
    ...(streak > 1 ? [`🔥 ${streak} days in a row`] : []),
    ...(url ? [url] : []),
  ].join('\n')
}

/** What both games share about the page they run in: today's date, saved progress and motion. */
import { dayNumber } from './daily'

/** Development only: `?day=3` plays that day without touching saved progress. */
const PREVIEW_DAY = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get('day')) || null : null

export const today = () => PREVIEW_DAY ?? dayNumber(new Date())

export function readSave(key: string): string | null {
  if (PREVIEW_DAY) return null
  try { return localStorage.getItem(key) } catch { return null }
}

export function writeSave(key: string, save: unknown) {
  if (PREVIEW_DAY) return
  try { localStorage.setItem(key, JSON.stringify(save)) } catch { /* private browsing: play on, unsaved */ }
}

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

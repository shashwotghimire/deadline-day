import { useState } from 'react'
import { FeeGame } from './FeeGame'
import type { Mode } from './parts'
import { PlayerGame } from './PlayerGame'
import { playButton, stopRound } from './sound'

export function App() {
  const [mode, setMode] = useState<Mode>('fee')
  function change(next: Mode) {
    if (next === mode) return
    stopRound()
    playButton()
    setMode(next)
  }
  return mode === 'fee' ? <FeeGame onMode={change} /> : <PlayerGame onMode={change} />
}

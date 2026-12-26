import { useEffect, useEffectEvent, useState } from 'react'
import { playAlarm } from './sound'

export const ROUND_SECONDS = 20
const LOW_SECONDS = 5
/** The alarm is silent until the last stretch, then beeps at these marks. */
const ALARMS = [5, 3.33, 1.67]

const secondsTo = (deadline: number) => Math.min(ROUND_SECONDS, Math.max(0, (deadline - Date.now()) / 1000))

/** Seconds left until `deadline` (epoch ms, or null when stopped). Calls `onEnd` once, at zero. */
export function useCountdown(deadline: number | null, onEnd: () => void) {
  const [left, setLeft] = useState(ROUND_SECONDS)
  const end = useEffectEvent(onEnd)

  useEffect(() => {
    if (deadline === null) return
    setLeft(Math.ceil(secondsTo(deadline)))
    let alarm = 0
    const id = setInterval(() => {
      const seconds = secondsTo(deadline)
      setLeft(Math.ceil(seconds))
      if (seconds === 0) {
        clearInterval(id)
        end()
        return
      }
      // A throttled tab can jump past several marks; beep once, not in a burst.
      const passed = ALARMS.filter((mark) => seconds <= mark).length
      if (passed > alarm) {
        alarm = passed
        playAlarm()
      }
    }, 50)
    return () => clearInterval(id)
  }, [deadline])

  return { left, low: deadline !== null && left <= LOW_SECONDS }
}

export function Dial({ left }: { left: number }) {
  return (
    <div className="dial" role="timer" aria-live="off" aria-label={`${left} seconds left`}>
      <i className="hand" />
      <span key={left}>{left}</span>
    </div>
  )
}

/** The bar under the guess. Give it `key={deadline}` so each round starts afresh. */
export function Drain({ deadline }: { deadline: number }) {
  // Fixed on mount: a resumed round starts part-way along.
  const [spent] = useState(() => ROUND_SECONDS - secondsTo(deadline))
  return (
    <div className="drain" aria-hidden="true">
      <i style={{ animationDuration: `${ROUND_SECONDS}s`, animationDelay: `${-spent}s` }} />
    </div>
  )
}

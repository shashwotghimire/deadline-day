/** Sounds are synthesised here, apart from the kickoff whistle, which is a real recording. */
import whistleUrl from './assets/whistle.mp3'
import { FALL, judge, startTime, timeline } from './reveal'

const MUTE_KEY = 'deadline-day-muted'
/** Big piles land faster than the ear can count, so thuds are thinned out. */
const MAX_THUDS = 26
const MAX_MISSING_THUDS = 12

let context: AudioContext | null = null
let master: GainNode | null = null
let muted = readMuted()
let round: { reactAt: number; thuds: GainNode; outcome: GainNode; guess: number; fee: number } | null = null
let lastTick = 0

function readMuted() {
  try { return localStorage.getItem(MUTE_KEY) === '1' } catch { return false }
}

export const isMuted = () => muted

export function setMuted(value: boolean) {
  muted = value
  try { localStorage.setItem(MUTE_KEY, value ? '1' : '0') } catch { /* private browsing */ }
  if (master && context) master.gain.setTargetAtTime(value ? 0 : 1, context.currentTime, 0.01)
}

/** Browsers only allow audio after a tap, so the context is made on first use. */
function audio() {
  if (!context) {
    if (typeof AudioContext === 'undefined') return null
    context = new AudioContext()
    master = context.createGain()
    master.gain.value = muted ? 0 : 1
    master.connect(limiter(context))
  }
  if (context.state !== 'running') void context.resume().catch(() => {})
  return { ctx: context, out: master! }
}

/** Evens out the loud moments and leaves headroom, so stacked thuds never crackle. */
export function limiter(ctx: BaseAudioContext) {
  const squash = ctx.createDynamicsCompressor()
  squash.threshold.value = -10
  squash.ratio.value = 12
  squash.attack.value = 0.002
  const headroom = ctx.createGain()
  headroom.gain.value = 0.64
  squash.connect(headroom).connect(ctx.destination)
  return squash
}

export function playButton(kind: 'main' | 'soft' = 'soft') {
  const a = audio()
  if (!a) return
  scheduleButton(a.ctx, a.out, kind, a.ctx.currentTime + 0.005)
}

/** Main is a cash-register key: clack, thunk, then a bright bell. Soft is just the key. */
export function scheduleButton(ctx: BaseAudioContext, out: AudioNode, kind: 'main' | 'soft', t: number) {
  const main = kind === 'main'
  noise(ctx, out, { t, length: 0.022, hold: 0.005, gain: main ? 1.5 : 1, freq: 3000 })
  tone(ctx, out, { t, from: main ? 210 : 340, to: main ? 70 : 150, length: main ? 0.13 : 0.07, hold: main ? 0.025 : 0.012, gain: main ? 0.95 : 0.6, type: 'sine' })
  // The key springing back up.
  noise(ctx, out, { t: t + 0.055, length: 0.018, hold: 0.004, gain: main ? 0.9 : 0.5, freq: 2100 })
  if (!main) return
  for (const [ratio, gain, length] of [[1, 0.24, 0.45], [2.76, 0.12, 0.25], [5.4, 0.05, 0.14]])
    tone(ctx, out, { t: t + 0.06, from: 1480 * ratio, to: 1480 * ratio, length, gain, type: 'sine' })
}

/** A ratchet click while the guess changes, higher for bigger amounts. `position` is 0 to 1. */
export function playTick(position: number) {
  const now = performance.now()
  if (now - lastTick < 35) return
  lastTick = now
  const a = audio()
  if (!a) return
  const t = a.ctx.currentTime + 0.005
  noise(a.ctx, a.out, { t, length: 0.016, hold: 0.003, gain: 0.5, freq: 2200 + 2600 * position })
  tone(a.ctx, a.out, { t, from: 380 + 420 * position, to: 200, length: 0.03, hold: 0.004, gain: 0.25, type: 'sine' })
}

let whistle: Promise<AudioBuffer | null> | null = null

/** Fetch and decode the whistle ahead of the first tap, so kickoff is instant. */
export function loadWhistle() {
  whistle ??= fetch(whistleUrl)
    .then((response) => response.arrayBuffer())
    .then((data) => new OfflineAudioContext(1, 1, 44100).decodeAudioData(data))
    .catch(() => null)
  return whistle
}

/** The referee starts the game. */
export function playKickoff() {
  const a = audio()
  if (!a) return
  scheduleButton(a.ctx, a.out, 'soft', a.ctx.currentTime + 0.005)
  void loadWhistle().then((buffer) => {
    if (buffer) scheduleWhistle(a.ctx, a.out, buffer, a.ctx.currentTime + 0.03)
  })
}

/** Three blasts for the end of the day's game. */
export function playFullTime() {
  const a = audio()
  if (!a) return
  void loadWhistle().then((buffer) => {
    if (buffer) for (const at of [0.15, 0.7, 1.25]) scheduleWhistle(a.ctx, a.out, buffer, a.ctx.currentTime + at)
  })
}

export function scheduleWhistle(ctx: BaseAudioContext, out: AudioNode, buffer: AudioBuffer, t: number) {
  const source = ctx.createBufferSource()
  const volume = ctx.createGain()
  source.buffer = buffer
  volume.gain.value = 1.1
  source.connect(volume).connect(out)
  source.start(t)
}

/** Two quick high beeps: the clock is running out. */
export function playAlarm() {
  const a = audio()
  if (a) scheduleAlarm(a.ctx, a.out, a.ctx.currentTime + 0.005)
}

export function scheduleAlarm(ctx: BaseAudioContext, out: AudioNode, t: number) {
  for (const at of [0, 0.12]) tone(ctx, out, { t: t + at, from: 880, to: 880, length: 0.1, hold: 0.045, gain: 0.45, type: 'sine' })
}

/** A low, dull thud: time is up. */
export function playTimeUp() {
  const a = audio()
  if (a) scheduleTimeUp(a.ctx, a.out, a.ctx.currentTime + 0.005)
}

export function scheduleTimeUp(ctx: BaseAudioContext, out: AudioNode, t: number) {
  tone(ctx, out, { t, from: 220, to: 58, length: 0.55, hold: 0.08, gain: 0.7, type: 'sine' })
  tone(ctx, out, { t, from: 330, to: 90, length: 0.35, hold: 0.05, gain: 0.2, type: 'triangle' })
  noise(ctx, out, { t, length: 0.5, hold: 0.05, gain: 0.45, freq: 400 })
}

/** A swoosh and two rising notes as a new player comes up and the clock starts. */
export function playClockStart() {
  const a = audio()
  if (!a) return
  const t = a.ctx.currentTime + 0.05
  noise(a.ctx, a.out, { t, length: 0.4, hold: 0.06, gain: 0.25, freq: 1600 })
  tone(a.ctx, a.out, { t, from: 440, to: 440, length: 0.22, gain: 0.22, type: 'triangle' })
  tone(a.ctx, a.out, { t: t + 0.13, from: 660, to: 660, length: 0.4, gain: 0.22, type: 'triangle' })
}

export function playRound(guess: number, fee: number, skipped = false) {
  const a = audio()
  if (!a) return
  stopRound()
  const thuds = a.ctx.createGain()
  const outcome = a.ctx.createGain()
  thuds.connect(a.out)
  outcome.connect(a.out)
  const t0 = a.ctx.currentTime + 0.01
  const reactAt = skipped ? t0 : t0 + timeline(guess).react
  round = { reactAt, thuds, outcome, guess, fee }
  if (!skipped) scheduleThuds(a.ctx, thuds, guess, fee, t0)
  scheduleOutcome(a.ctx, outcome, guess, fee, reactAt)
}

/** Cash landing with no verdict yet. */
export function playPile(fee: number) {
  const a = audio()
  if (!a) return
  stopRound()
  const thuds = a.ctx.createGain()
  thuds.connect(a.out)
  const t0 = a.ctx.currentTime + 0.01
  round = { reactAt: t0, thuds, outcome: a.ctx.createGain(), guess: fee, fee }
  scheduleThuds(a.ctx, thuds, fee, fee, t0)
}

/** The jackpot for the right player, or the sad trombone. */
export function playVerdict(right: boolean) {
  const a = audio()
  if (!a) return
  stopRound()
  const outcome = a.ctx.createGain()
  outcome.connect(a.out)
  const t = a.ctx.currentTime + 0.01
  round = { reactAt: t, thuds: a.ctx.createGain(), outcome, guess: 1, fee: 1 }
  if (right) jackpot(a.ctx, outcome, t)
  else sadTrombone(a.ctx, outcome, t + 0.06)
}

/** Two short, low buzzes: not that player. */
export function playWrong() {
  const a = audio()
  if (!a) return
  const t = a.ctx.currentTime + 0.005
  for (const at of [0, 0.13]) tone(a.ctx, a.out, { t: t + at, from: 175, to: 150, length: 0.1, hold: 0.05, gain: 0.3, type: 'sawtooth', lowpass: 1100 })
}

/** Cut the falling cash and go straight to the result, unless that is already playing. */
export function skipRound() {
  if (!round || !context || !master) return
  const now = context.currentTime
  fadeOut(round.thuds, now)
  if (now >= round.reactAt) return
  fadeOut(round.outcome, now)
  const outcome = context.createGain()
  outcome.connect(master)
  scheduleOutcome(context, outcome, round.guess, round.fee, now + 0.02)
  round = { ...round, outcome, reactAt: now }
}

export function stopRound() {
  if (!round || !context) return
  fadeOut(round.thuds, context.currentTime)
  fadeOut(round.outcome, context.currentTime)
  round = null
}

function fadeOut(node: GainNode, now: number) {
  node.gain.setTargetAtTime(0, now, 0.008)
  setTimeout(() => node.disconnect(), 100)
}

export function scheduleThuds(ctx: BaseAudioContext, out: AudioNode, guess: number, fee: number, t0: number) {
  for (const i of sample(0, guess, MAX_THUDS))
    thud(ctx, out, t0 + startTime(i, guess, fee) + FALL, 105 + 45 * (i / guess), i === guess - 1 ? 0.95 : 0.42)
  // The missing cash lands harder and lower.
  for (const i of sample(guess, fee, MAX_MISSING_THUDS))
    thud(ctx, out, t0 + startTime(i, guess, fee) + FALL, 78, i === fee - 1 ? 0.8 : 0.34)
}

export function scheduleOutcome(ctx: BaseAudioContext, out: AudioNode, guess: number, fee: number, t: number) {
  const { kind, golden } = judge(guess, fee)
  if (kind === 'exact') jackpot(ctx, out, t)
  // A near miss: no loser noises.
  else if (golden) chime(ctx, out, t + 0.1, [784, 1047, 1319], 0.3)
  else if (kind === 'under') {
    sadTrombone(ctx, out, t + 0.06)
  } else {
    // Air leaking out as the top of the pile sags, then a thump.
    tone(ctx, out, { t, from: 420, to: 105, length: 0.62, gain: 0.42, type: 'sawtooth', lowpass: 900, wobble: 11 })
    noise(ctx, out, { t, length: 0.6, gain: 0.18, freq: 1400 })
    thud(ctx, out, t + 0.62, 80, 0.7)
  }
}

/** Wah, wah, wah, waaaah. */
function sadTrombone(ctx: BaseAudioContext, out: AudioNode, t: number) {
  const notes = [[0, 233, 0.27], [0.3, 220, 0.27], [0.6, 208, 0.27], [0.9, 196, 1.15]]
  notes.forEach(([at, freq, length], i) => {
    const last = i === notes.length - 1
    const start = t + at
    const end = start + length
    // A plunger mute opening and closing over the bell.
    const mute = ctx.createBiquadFilter()
    mute.Q.value = 3.5
    mute.frequency.setValueAtTime(350, start)
    mute.frequency.linearRampToValueAtTime(1500, start + 0.09)
    mute.frequency.linearRampToValueAtTime(last ? 700 : 380, end)
    const volume = ctx.createGain()
    volume.gain.setValueAtTime(0, start)
    volume.gain.linearRampToValueAtTime(0.3, start + 0.035)
    volume.gain.setValueAtTime(0.3, end - (last ? 0.6 : 0.07))
    volume.gain.linearRampToValueAtTime(0, end)
    mute.connect(volume).connect(out)
    for (const detune of [1, 1.005]) {
      const horn = ctx.createOscillator()
      horn.type = 'sawtooth'
      // Scoop up into each note; the last one gives up and slides away.
      horn.frequency.setValueAtTime(freq * 0.94 * detune, start)
      horn.frequency.linearRampToValueAtTime(freq * detune, start + 0.06)
      if (last) {
        horn.frequency.setValueAtTime(freq * detune, start + 0.45)
        horn.frequency.linearRampToValueAtTime(freq * 0.8 * detune, end)
        const shake = ctx.createOscillator()
        const depth = ctx.createGain()
        shake.frequency.value = 6
        depth.gain.setValueAtTime(0, start + 0.1)
        depth.gain.linearRampToValueAtTime(9, start + 0.4)
        shake.connect(depth).connect(horn.frequency)
        shake.start(start)
        shake.stop(end)
      }
      horn.connect(mute)
      horn.start(start)
      horn.stop(end + 0.02)
    }
  })
}

/** A stadium going up: a swell of voices, a few whistles, then applause dying away. */
function crowd(ctx: BaseAudioContext, out: AudioNode, t: number) {
  for (const [freq, gain] of [[480, 0.75], [950, 0.62], [1900, 0.24]]) {
    const source = ctx.createBufferSource()
    source.buffer = noiseBuffer(ctx)
    source.loop = true
    const voice = ctx.createBiquadFilter()
    voice.type = 'bandpass'
    voice.Q.value = 1.3
    voice.frequency.setValueAtTime(freq * 0.75, t)
    voice.frequency.linearRampToValueAtTime(freq * 1.15, t + 0.5)
    voice.frequency.linearRampToValueAtTime(freq * 0.85, t + 2.6)
    const volume = ctx.createGain()
    volume.gain.setValueAtTime(0, t)
    volume.gain.linearRampToValueAtTime(gain, t + 0.35)
    volume.gain.setValueAtTime(gain, t + 1)
    volume.gain.linearRampToValueAtTime(0, t + 2.7)
    source.connect(voice).connect(volume).connect(out)
    source.start(t)
    source.stop(t + 2.75)
  }
  for (const [at, from, to] of [[0.55, 1900, 2700], [0.95, 2200, 3000], [1.3, 1800, 2500]])
    tone(ctx, out, { t: t + at, from, to, length: 0.28, gain: 0.05, type: 'sine', wobble: 25 })
  for (let i = 0; i < 45; i++)
    noise(ctx, out, { t: t + 0.7 + i * 0.042 + Math.random() * 0.03, length: 0.025, gain: 0.16 * (1 - i / 50), freq: 1100 + Math.random() * 900 })
}

/** Impact, a run up the scale, then a big held chord with coins and paper raining over it. */
function jackpot(ctx: BaseAudioContext, out: AudioNode, t: number) {
  thud(ctx, out, t, 70, 0.9)
  crowd(ctx, out, t)
  noise(ctx, out, { t, length: 0.7, gain: 0.16, freq: 5200 })
  chime(ctx, out, t + 0.03, [523, 659, 784, 1047, 1319, 1568], 0.24)
  const chord = t + 0.48
  thud(ctx, out, chord, 85, 0.6)
  for (const f of [262, 392, 523, 659, 784]) {
    tone(ctx, out, { t: chord, from: f, to: f, length: 1.3, gain: 0.13, type: 'sawtooth', lowpass: 2400 })
    tone(ctx, out, { t: chord, from: f * 1.006, to: f * 1.006, length: 1.3, gain: 0.09, type: 'sawtooth', lowpass: 2400 })
  }
  for (let i = 0; i < 16; i++) {
    const at = chord + 0.05 + i * 0.065
    const coin = [2093, 2637, 3136, 2349][i % 4]
    tone(ctx, out, { t: at, from: coin, to: coin, length: 0.16, gain: 0.06 * (1 - i / 20), type: 'sine' })
    noise(ctx, out, { t: at, length: 0.05, gain: 0.08 * (1 - i / 20), freq: 3200 + 500 * (i % 3) })
  }
}

function chime(ctx: BaseAudioContext, out: AudioNode, t: number, notes: number[], gain: number) {
  notes.forEach((f, i) => {
    tone(ctx, out, { t: t + i * 0.07, from: f, to: f, length: 0.55, gain, type: 'triangle' })
    tone(ctx, out, { t: t + i * 0.07, from: f * 2, to: f * 2, length: 0.3, gain: gain * 0.3, type: 'sine' })
  })
}

/** Up to `max` indexes spread evenly over [from, to), always ending on the last one. */
export function sample(from: number, to: number, max: number): number[] {
  const count = Math.max(0, to - from)
  if (count <= max) return Array.from({ length: count }, (_, i) => from + i)
  return Array.from({ length: max }, (_, i) => from + Math.round((i * (count - 1)) / (max - 1)))
}

function thud(ctx: BaseAudioContext, out: AudioNode, t: number, freq: number, gain: number) {
  // Weight: a deep drop that rings longer the harder it lands.
  tone(ctx, out, { t, from: freq * 2, to: freq * 0.45, length: 0.13 + 0.14 * gain, gain, type: 'sine' })
  // Knock: the part small phone speakers can actually play.
  tone(ctx, out, { t, from: freq * 4.2, to: freq * 1.8, length: 0.06, gain: gain * 0.4, type: 'triangle' })
  // The papery slap on top.
  noise(ctx, out, { t, length: 0.05, gain: gain * 0.6, freq: 1700 })
}

interface Tone {
  t: number; from: number; to: number; length: number; gain: number
  type: OscillatorType; lowpass?: number; wobble?: number
  /** Seconds at full volume before it dies away. */
  hold?: number
}

function tone(ctx: BaseAudioContext, out: AudioNode, o: Tone) {
  const osc = ctx.createOscillator()
  osc.type = o.type
  osc.frequency.setValueAtTime(o.from, o.t)
  osc.frequency.exponentialRampToValueAtTime(o.to, o.t + o.length)
  let last: AudioNode = osc
  if (o.lowpass) {
    const filter = ctx.createBiquadFilter()
    filter.frequency.value = o.lowpass
    last = last.connect(filter)
  }
  if (o.wobble) {
    const lfo = ctx.createOscillator()
    const depth = ctx.createGain()
    lfo.frequency.value = o.wobble
    depth.gain.value = 14
    lfo.connect(depth).connect(osc.frequency)
    lfo.start(o.t)
    lfo.stop(o.t + o.length)
  }
  last.connect(envelope(ctx, o.t, o.length, o.gain, o.hold)).connect(out)
  osc.start(o.t)
  osc.stop(o.t + o.length + 0.02)
}

const noiseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>()

function noiseBuffer(ctx: BaseAudioContext) {
  let buffer = noiseBuffers.get(ctx)
  if (!buffer) {
    buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    noiseBuffers.set(ctx, buffer)
  }
  return buffer
}

function noise(ctx: BaseAudioContext, out: AudioNode, o: { t: number; length: number; gain: number; freq: number; hold?: number }) {
  const source = ctx.createBufferSource()
  source.buffer = noiseBuffer(ctx)
  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.value = o.freq
  filter.Q.value = 0.8
  source.connect(filter).connect(envelope(ctx, o.t, o.length, o.gain, o.hold)).connect(out)
  source.start(o.t, Math.random() * 0.3, o.length + 0.02)
}

function envelope(ctx: BaseAudioContext, t: number, length: number, gain: number, hold = 0) {
  const node = ctx.createGain()
  node.gain.setValueAtTime(0, t)
  node.gain.linearRampToValueAtTime(gain, t + 0.002)
  node.gain.setValueAtTime(gain, t + 0.002 + hold)
  node.gain.exponentialRampToValueAtTime(0.0005, t + length)
  node.gain.linearRampToValueAtTime(0, t + length + 0.01)
  return node
}

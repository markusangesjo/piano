import { getFrequency, type PianoKey } from './pitch'

const ATTACK_TIME = 0.018
const PEAK_TIME = 0.11
const RELEASE_TIME = 1.65
const MASTER_VOLUME = 0.82

type BrowserAudioContext = typeof AudioContext
type AudioContextWindow = typeof window & { webkitAudioContext?: BrowserAudioContext }

let audioContext: AudioContext | null = null
let masterOutput: GainNode | null = null
let masterOutputContext: AudioContext | null = null
let closingAudioContext: AudioContext | null = null
let closingAudioContextPromise: Promise<void> | null = null

const samples = new Map<number, { buffer: AudioBuffer; gain: number }>()

// Decode before the first gesture without starting an output device. Prioritize
// the teaching octave, and keep decoded samples across playback/mic switches.
export async function preloadPiano() {
  if (!window.OfflineAudioContext) return
  let decoder: OfflineAudioContext
  try {
    decoder = new OfflineAudioContext(2, 1, 44100)
  } catch { return }
  const queue = [60, 63, 66, 69, 72, 57, 75, 78, 81, 84, 48, 51, 54, 87, 90, 93]
  async function load() {
    while (queue.length) {
      const midi = queue.shift()!
      const file = ['C', 'Ds', 'Fs', 'A'][(midi % 12) / 3] + (Math.floor(midi / 12) - 1)
      try {
        const response = await fetch(`${import.meta.env.BASE_URL}piano/${file}.mp3`)
        if (!response.ok) continue
        const buffer = await decoder.decodeAudioData(await response.arrayBuffer())
        // Even out large level differences without flattening the piano's decay.
        const attack = buffer.getChannelData(0).subarray(0, 22050)
        let energy = 0
        for (const value of attack) energy += value * value
        const rms = Math.sqrt(energy / attack.length)
        samples.set(midi, { buffer, gain: Math.min(3, (0.1 / rms) ** 0.8) })
      } catch { /* Missing recordings use the synthesizer below. */ }
    }
  }
  await Promise.all([load(), load()])
}

function getAudioContext() {
  if (audioContext) return audioContext
  const AudioContextClass = window.AudioContext || (window as AudioContextWindow).webkitAudioContext
  if (!AudioContextClass) return null
  audioContext = new AudioContextClass({ latencyHint: 'interactive' })
  return audioContext
}

function getMasterOutput(context: AudioContext) {
  if (masterOutput && masterOutputContext === context) return masterOutput

  const compressor = context.createDynamicsCompressor()
  compressor.threshold.value = -22
  compressor.knee.value = 24
  compressor.ratio.value = 2.2
  compressor.attack.value = 0.012
  compressor.release.value = 0.32

  const gain = context.createGain()
  gain.gain.value = MASTER_VOLUME

  compressor.connect(gain).connect(context.destination)
  masterOutput = gain
  masterOutputContext = context
  return masterOutput
}

export async function resetAudioState() {
  const context = audioContext
  audioContext = null
  masterOutput = null
  masterOutputContext = null
  if (!context || context.state === 'closed') return
  if (closingAudioContext === context && closingAudioContextPromise) {
    await closingAudioContextPromise
    return
  }

  closingAudioContext = context
  const closePromise = context.close()
  closingAudioContextPromise = closePromise.finally(() => {
    if (closingAudioContext === context && closingAudioContextPromise === closePromise) {
      closingAudioContext = null
      closingAudioContextPromise = null
    }
  })
  await closingAudioContextPromise
}

type Release = () => void

function sampledVoice(context: AudioContext, frequency: number, volume: number, durationMs?: number): Release | undefined {
  const midi = Math.round(69 + 12 * Math.log2(frequency / 440))
  const root = Math.round(midi / 3) * 3
  const sample = samples.get(root)
  if (!sample) return
  const source = context.createBufferSource()
  const envelope = context.createGain()
  source.buffer = sample.buffer
  source.playbackRate.value = 2 ** ((midi - root) / 12)
  envelope.gain.value = sample.gain * volume
  source.connect(envelope).connect(getMasterOutput(context))
  const now = context.currentTime
  source.start(now)
  function damp(time: number) {
    // Let even a quick tap speak, then close the damper without clicking.
    const release = Math.max(now + 0.09, time)
    envelope.gain.setTargetAtTime(0, release, midi < 60 ? 0.085 : 0.055)
    source.stop(release + 0.5)
  }
  if (durationMs !== undefined) damp(now + durationMs / 1000)
  return () => damp(context.currentTime)
}

async function startVoice(pitch: PianoKey | number, volume: number, durationMs?: number): Promise<Release | undefined> {
  try {
    const context = getAudioContext()
    if (!context) return
    if (context.state !== 'running') await context.resume()
    if (context !== audioContext) return

    const frequency = typeof pitch === 'number' ? 440 * 2 ** ((pitch - 69) / 12) : getFrequency(pitch)
    if (!frequency) return
    const release = sampledVoice(context, frequency, volume, durationMs)
    if (release) return release
    const now = context.currentTime
    const holdUntil = now + Math.max(PEAK_TIME, (durationMs ?? 12000) / 1000)
    const releaseAt = holdUntil + 0.18
    const voiceMix = context.createGain()
    const filter = context.createBiquadFilter()

    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(3200, now)
    filter.frequency.exponentialRampToValueAtTime(1450, releaseAt)
    filter.Q.value = 0.55

    voiceMix.gain.setValueAtTime(0.0001, now)
    voiceMix.gain.exponentialRampToValueAtTime(0.38, now + ATTACK_TIME)
    voiceMix.gain.exponentialRampToValueAtTime(0.22, now + PEAK_TIME)
    voiceMix.gain.exponentialRampToValueAtTime(0.09, holdUntil)
    voiceMix.gain.exponentialRampToValueAtTime(0.0001, releaseAt)

    const voices = [
      { type: 'triangle' as OscillatorType, multiple: 1, level: 0.95, startRatio: 1.002 },
      { type: 'sine' as OscillatorType, multiple: 2, level: 0.16, startRatio: 1.003 },
      { type: 'sine' as OscillatorType, multiple: 3, level: 0.045, startRatio: 0.998 },
    ].map(({ type, multiple, level, startRatio }) => {
      const osc = context.createOscillator()
      const partialGain = context.createGain()
      osc.type = type
      osc.frequency.setValueAtTime(frequency * startRatio * multiple, now)
      osc.frequency.exponentialRampToValueAtTime(frequency * multiple, now + 0.03)
      partialGain.gain.value = level * volume
      osc.connect(partialGain).connect(voiceMix)
      osc.start(now)
      osc.stop(releaseAt + 0.05)
      return osc
    })

    voiceMix.connect(filter).connect(getMasterOutput(context))
    return () => {
      const time = Math.max(now + PEAK_TIME, context.currentTime)
      voiceMix.gain.cancelScheduledValues?.(time + 0.001)
      voiceMix.gain.setTargetAtTime?.(0, time, 0.045)
      for (const osc of voices) osc.stop(time + 0.3)
    }
  } catch { /* sound is a lovely extra, never a requirement */ }
}

export async function playTone(pitch: PianoKey | number, durationMs = RELEASE_TIME * 1000, volume = 1) {
  await startVoice(pitch, volume, durationMs)
}

export function holdTone(pitch: PianoKey | number): Release {
  const voice = startVoice(pitch, 1)
  return () => {
    void voice.then(release => release?.()).catch(() => {})
  }
}

// Safari may require a touchend gesture to enable audio on the first tap.
export function resumeTouchAudio() {
  if (audioContext?.state === 'suspended') void audioContext.resume().catch(() => {})
}

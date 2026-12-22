import { TICK_MS, type GoldenStep } from './golden'
import { rollSongs, type RollSongId } from './rollSongs'

const shapes = [
  { name: 'F', bass: 53, right: [65, 69, 72], bassFinger: 2 },
  { name: 'Am', bass: 57, right: [69, 72, 76], bassFinger: 1 },
  { name: 'E', bass: 52, right: [64, 68, 71], bassFinger: 4 },
  { name: 'C', bass: 48, right: [60, 64, 67], bassFinger: 5 },
  { name: 'G', bass: 55, right: [67, 71, 74], bassFinger: 1 },
  { name: 'D', bass: 50, right: [62, 66, 69], bassFinger: 4 },
  { name: 'Em', bass: 52, right: [64, 67, 71], bassFinger: 3 },
] as const

export function chordExercise(hand: 'left' | 'right' | 'both', progression: readonly typeof shapes[number]['name'][] = ['C', 'G', 'D', 'Em']): GoldenStep[] {
  return progression.map((name, index) => {
    const { bass, right, bassFinger } = shapes.find(shape => shape.name === name)!
    const notes = [
      ...(hand === 'right' ? [] : [{ midi: bass, hand: 'left' as const, finger: bassFinger }]),
      ...(hand === 'left' ? [] : right.map((midi, i) => ({ midi, hand: 'right' as const, finger: [1, 3, 5][i] }))),
    ]
    return {
      time: index * 8 * TICK_MS, duration: 7 * TICK_MS,
      left: hand === 'right' ? undefined : bass, right: hand === 'left' ? undefined : right[0],
      thumbs: { left: name === 'Am' || name === 'E' ? 57 : 55, right: right[0] }, finger: notes[0].finger,
      chord: { name, notes },
    }
  })
}

export function notesFor(step: GoldenStep) {
  return step.chord?.notes ?? [{
    midi: step.left ?? step.right!, hand: step.left !== undefined ? 'left' as const : 'right' as const, finger: step.finger,
  }]
}

export function chordPart(songId: RollSongId, hand: 'left' | 'right' | 'both', part: number) {
  const song = rollSongs[songId]
  if (part === -1) return chordExercise(hand, song.progression)
  const changes = part ? song.accompaniment[part - 1] : song.accompaniment.flat()
  const melody = song.phrases.flat()
  const last = melody[melody.length - 1]
  const end = part && part < song.phrases.length ? song.phrases[part][0].time : last.time + last.duration
  const steps = chordExercise(hand, changes.map(([, chord]) => chord))
  return steps.map((step, i) => {
    const time = changes[i][0] * song.beatUnit
    const next = changes[i + 1]
    return { ...step, time, duration: (next ? next[0] * song.beatUnit : end) - time }
  })
}

// Measure only the target fundamentals and their neighbours. A Hann window
// reduces leakage from other notes. Require a local peak on two readings.
export function createChordDetector(size: number, sampleRate: number) {
  const window = Float32Array.from({ length: size }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (size - 1)))
  const samples = new Float32Array(size)
  let previous = new Set<number>()
  let lastTargets: readonly number[] | undefined
  function power(midi: number) {
    const hz = 440 * 2 ** ((midi - 69) / 12)
    const coefficient = 2 * Math.cos(2 * Math.PI * hz / sampleRate)
    let a = 0, b = 0
    for (let i = 0; i < size; i++) {
      const value = samples[i] + coefficient * a - b
      b = a
      a = value
    }
    return a * a + b * b - coefficient * a * b
  }
  return (input: Float32Array, targets: readonly number[]) => {
    if (targets !== lastTargets) previous.clear()
    lastTargets = targets
    let energy = 0
    for (let i = 0; i < size; i++) {
      samples[i] = input[i] * window[i]
      energy += input[i] ** 2
    }
    const minimum = Math.max(0.003 ** 2, energy / size * 0.025) * (size / 4) ** 2
    const found = targets.filter(midi => {
      const peak = power(midi)
      return peak > minimum && peak > 1.25 * Math.max(power(midi - 1), power(midi + 1))
    })
    const stable = found.filter(midi => previous.has(midi))
    previous = new Set(found)
    return stable
  }
}

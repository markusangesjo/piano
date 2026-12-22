import type { GoldenStep } from './golden'

// Single-note beginner arrangements. Each list item is a MIDI note or a
// [note, length] pair. The longer notes also leave room for hand changes.
type Note = number | [number, number]
function timeline(unit: number) {
  let time = 0
  return (left: number[], right: number[]) => (notes: Note[]): GoldenStep[] => notes.map(note => {
    const [midi, length] = typeof note === 'number' ? [note, 1] : note
    const hand = left.includes(midi) ? 'left' : 'right'
    const finger = (hand === 'left' ? left : right).indexOf(midi) + 1
    const step = {
      time, duration: length * unit, hold: length > 1, finger,
      thumbs: { left: left[0], right: right[0] }, [hand]: midi,
    }
    time += step.duration
    return step
  })
}

// Keep the original nine notes in the app's lower octave. The answering
// phrases shift both hands down, then return to the opening position.
const elise = 240
const eliseLine = timeline(elise)
const theme = eliseLine([60, 59, 57], [62, 63, 64])
const answer = eliseLine([52, 50, 48], [55, 56, 57, 59, 60])
const opening: Note[] = [64, 63, 64, 63, 64, 59, 62, 60, [57, 3]]
const reply: Note[] = [48, 52, 57, [59, 3]]
const twinkle = timeline(500)([64, 62, 60], [65, 67, 69])
const first: Note[] = [60, 60, 67, 67, 69, 69, [67, 2], 65, 65, 64, 64, 62, 62, [60, 2]]
const middle: Note[] = [67, 67, 65, 65, 64, 64, [62, 2]]
const spain = timeline(300)

export const beginnerSongs = {
  'fur-elise': {
    title: 'Für Elise', artist: 'Ludwig van Beethoven', source: null,
    beatUnit: elise, progression: ['Am', 'E', 'Am', 'E'],
    phrases: [
      theme(opening),
      answer([...reply, 52, 56, 59, [60, 3]]),
      [...answer([52]), ...theme(opening)],
      answer([...reply, 52, 60, 59, [57, 4]]),
    ],
    accompaniment: [
      [[0, 'Am'], [5, 'E'], [8, 'Am']],
      [[11, 'Am'], [14, 'E'], [20, 'Am']],
      [[23, 'Am'], [29, 'E'], [32, 'Am']],
      [[35, 'Am'], [38, 'E'], [44, 'Am']],
    ],
  },
  twinkle: {
    title: 'Blinka lilla stjärna', artist: '', source: null,
    beatUnit: 500, progression: ['C', 'F', 'G', 'C'],
    phrases: [twinkle(first), twinkle([...middle, ...middle]), twinkle(first)],
    accompaniment: [
      [[0, 'C'], [4, 'F'], [6, 'C'], [8, 'F'], [10, 'C'], [12, 'G'], [14, 'C']],
      [[16, 'C'], [18, 'F'], [20, 'C'], [22, 'G'], [24, 'C'], [26, 'F'], [28, 'C'], [30, 'G']],
      [[32, 'C'], [36, 'F'], [38, 'C'], [40, 'F'], [42, 'C'], [44, 'G'], [46, 'C']],
    ],
  },
  spain: {
    title: 'Spanien är ett land där man dansar tango', artist: '', source: null,
    beatUnit: 300, progression: ['C', 'F', 'G', 'C'],
    phrases: [
      spain([64, 62, 60], [65, 67, 69])([[67, 2], 67, 69, [67, 2], 65, 64]),
      spain([62, 60], [64, 65, 67])([[64, 2], 62, 60, [62, 2], [60, 4]]),
    ],
    accompaniment: [[[0, 'C'], [3, 'F'], [4, 'C'], [6, 'G']], [[8, 'C'], [12, 'G'], [14, 'C']]],
  },
} as const

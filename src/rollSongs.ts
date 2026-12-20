import { GOLDEN, type GoldenStep } from './golden'

// Emmy Köhler's melody in G major. Each row starts with its pickup.
// Times are in eighth notes, with one eighth rest after each eight-note phrase.
const eighth = 375 // 80 quarter notes per minute
const thumbs = { left: 67, right: 69 }
const fingers: Record<number, number> = { 62: 4, 64: 3, 66: 2, 67: 1, 69: 1, 71: 2, 72: 3, 74: 4 }

function line(start: number, notes: number[]): GoldenStep[] {
  const shortPickup = notes.length === 6
  return notes.map((midi, i) => ({
    time: (start + 2 * i - (shortPickup && i > 0 ? 1 : 0)) * eighth,
    duration: (shortPickup && i === 0 ? 1 : shortPickup && i === 5 ? 6 : 2) * eighth,
    thumbs, finger: fingers[midi], hold: shortPickup && i === 5,
    ...(midi <= thumbs.left ? { left: midi } : { right: midi }),
  }))
}

export const rollSongs = {
  golden: {
    title: 'Golden', artist: 'HUNTR/X', phrases: GOLDEN,
    source: 'https://www.youtube.com/watch?v=o46zRIL4SRI',
    progression: ['C', 'G', 'D', 'Em'],
  },
  juleljus: {
    title: 'Nu tändas tusen juleljus', artist: 'Emmy Köhler',
    source: 'https://api.frianoter.se/verk/nu-tandas-tusen-juleljus/filer/Nu_taendas_tusen_julelju.pdf',
    phrases: [
      line(0, [62, 71, 71, 69, 69, 67, 64, 62]),
      line(17, [62, 64, 64, 69, 66, 62]),
      line(32, [62, 74, 74, 72, 72, 71, 67, 64]),
      line(49, [64, 66, 66, 69, 69, 67]),
    ],
    progression: ['G', 'C', 'D', 'G'],
  },
} as const

export type RollSongId = keyof typeof rollSongs
export const rollSongIds = Object.keys(rollSongs) as RollSongId[]

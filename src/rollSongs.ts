import { beginnerSongs } from './songs'
import type { Language } from './types'
import { GOLDEN, TICK_MS, type GoldenStep } from './golden'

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
    beatUnit: TICK_MS,
    // Simplified accompaniment in the tutorial's time grid. Each row starts
    // at a section boundary so individual sections are playable on their own.
    accompaniment: [
      [[0, 'C'], [12, 'G'], [24, 'D'], [36, 'Em'], [48, 'C'], [60, 'G'], [72, 'D'], [84, 'Em']],
      [[92, 'C'], [108, 'G'], [120, 'D'], [131, 'Em'], [144, 'C'], [156, 'G'], [168, 'D'], [179, 'Em']],
      [[192, 'C'], [204, 'G'], [213, 'D'], [225, 'Em'], [240, 'C'], [252, 'G'], [261, 'D']],
      [[279, 'C'], [291, 'G'], [300, 'D'], [311, 'Em'], [324, 'C'], [336, 'G'], [348, 'D'], [359, 'Em'], [375, 'D']],
      [[384, 'C'], [396, 'D'], [405, 'G'], [416, 'Em'], [432, 'C'], [444, 'D'], [453, 'G'], [459, 'D'], [464, 'G']],
    ],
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
    beatUnit: eighth,
    accompaniment: [
      [[0, 'G'], [6, 'D'], [10, 'C'], [14, 'G']],
      [[17, 'C'], [22, 'D']],
      [[32, 'G'], [38, 'C'], [42, 'G'], [46, 'Em']],
      [[49, 'D'], [58, 'G']],
    ],
  },
  ...beginnerSongs,
} as const

export type RollSongId = keyof typeof rollSongs
export const rollSongIds = Object.keys(rollSongs) as RollSongId[]

export function songTitle(id: RollSongId, language: Language) {
  if (language === 'en') {
    if (id === 'twinkle') return 'Twinkle Twinkle Little Star'
    if (id === 'spain') return 'Spain Is a Country Where You Dance Tango'
  }
  return rollSongs[id].title
}

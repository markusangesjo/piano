// Piano Beginner, https://youtu.be/o46zRIL4SRI. Each pair is [onset tick, MIDI].
// The falling notes move about 8.1 ticks per two seconds in the reference.
export const TICK_MS = 2000 / 8.1

export type GoldenStep = {
  hold?: boolean
  chord?: { name: string; notes: { midi: number; hand: 'left' | 'right'; finger: number }[] }
  time: number; duration: number; left?: number; right?: number; finger: number
  thumbs: { left: number; right: number }
}

// Stops before the next onset (rests visible in the tutorial), plus the ending.
const releases: Record<number, number> = { 14: 18, 131: 135, 225: 231, 267: 276, 416: 423, 464: 472 }

// Hand placement follows the melody upwards across the keyboard.
function phrase(thumbs: GoldenStep['thumbs'], fingers: Record<number, number>, notes: [number, number][], end: number): GoldenStep[] {
  return notes.map(([tick, midi], i) => ({
    thumbs,
    time: tick * TICK_MS,
    duration: ((releases[tick] ?? notes[i + 1]?.[0] ?? end) - tick) * TICK_MS,
    finger: fingers[midi],
    ...(midi <= thumbs.left ? { left: midi } : { right: midi }),
  }))
}

export const GOLDEN = [
  phrase({ left: 71, right: 74 }, { 64: 5, 66: 4, 67: 3, 69: 2, 71: 1, 74: 1, 76: 2, 78: 3 }, [
    [0, 69], [1, 71], [2, 71], [3, 71], [6, 69], [7, 71], [8, 71],
    [9, 71], [14, 74], [19, 67], [20, 67], [21, 69], [26, 74], [31, 66],
    [32, 66], [33, 67], [34, 66], [35, 64], [39, 69], [41, 67], [44, 71],
    [48, 67], [49, 69], [50, 71], [51, 71], [54, 67], [55, 69], [56, 71],
    [57, 71], [62, 74], [67, 67], [68, 67], [69, 69], [74, 78], [79, 76],
    [80, 78], [81, 76], [83, 76], [84, 78], [86, 76], [88, 76], [90, 74],
  ], 92),
  phrase({ left: 76, right: 77 }, { 74: 2, 76: 1, 78: 2, 79: 3, 81: 4, 83: 5 }, [
    [92, 81], [95, 81], [98, 81], [101, 74], [102, 74], [104, 81], [107, 81],
    [110, 81], [113, 74], [114, 79], [117, 81], [119, 81], [121, 81], [123, 81],
    [125, 81], [127, 81], [129, 81], [131, 83], [137, 74], [138, 74], [140, 81],
    [143, 81], [146, 81], [149, 74], [150, 74], [152, 81], [155, 81], [158, 81],
    [159, 83], [162, 74], [165, 81], [167, 81], [169, 81], [171, 81], [173, 79],
    [175, 78], [177, 78], [179, 76], [181, 74], [182, 76], [183, 76], [184, 76],
    [186, 76], [189, 76],
  ], 192),
  phrase({ left: 79, right: 81 }, { 74: 4, 76: 3, 78: 2, 79: 1, 81: 1, 83: 2, 84: 3, 86: 4, 88: 5 }, [
    [192, 79], [195, 84], [198, 83], [201, 74], [204, 79], [207, 88], [210, 86],
    [213, 78], [216, 81], [219, 86], [222, 84], [224, 84], [225, 83], [234, 78],
    [237, 76], [240, 79], [243, 84], [246, 83], [249, 74], [252, 79], [255, 88],
    [258, 86], [261, 78], [264, 81], [267, 86],
  ], 279),
  phrase({ left: 83, right: 84 }, { 76: 5, 79: 3, 81: 2, 83: 1, 84: 1, 86: 2, 88: 3, 90: 4, 91: 5 }, [
    [279, 83], [281, 83], [283, 88], [285, 88], [288, 88], [291, 88], [293, 83],
    [294, 83], [296, 86], [297, 86], [300, 86], [303, 86], [304, 86], [305, 86],
    [306, 86], [307, 84], [308, 84], [309, 84], [311, 83], [315, 86], [316, 86],
    [317, 86], [318, 86], [319, 84], [320, 84], [321, 84], [323, 83], [327, 81],
    [329, 83], [331, 79], [333, 88], [336, 88], [339, 91], [341, 90], [342, 88],
    [344, 86], [345, 86], [348, 86], [351, 86], [352, 86], [353, 86], [354, 86],
    [355, 84], [356, 84], [357, 84], [359, 83], [363, 86], [364, 86], [365, 86],
    [366, 86], [367, 84], [368, 84], [369, 84], [371, 83], [375, 81], [377, 83],
    [379, 79], [381, 76],
  ], 384),
  phrase({ left: 83, right: 84 }, { 74: 5, 76: 4, 78: 3, 79: 2, 83: 1, 84: 1, 86: 2, 88: 3, 90: 3, 91: 4, 93: 5 }, [
    [384, 79], [387, 84], [390, 83], [393, 74], [396, 78], [399, 88], [402, 86],
    [405, 79], [408, 83], [411, 93], [414, 90], [416, 91], [426, 78], [429, 76],
    [432, 79], [435, 84], [438, 83], [441, 74], [444, 78], [447, 88], [450, 86],
    [453, 79], [456, 83], [459, 93], [462, 90], [464, 91],
  ], 472),
]

// Move the right hand one white key up for the two high endings.
for (const step of GOLDEN[4]) {
  const tick = Math.round(step.time / TICK_MS)
  if ((tick >= 405 && tick < 426) || tick >= 453) {
    step.thumbs = { left: 83, right: 86 }
  }
}

export function rewindIndex(steps: GoldenStep[], current: number) {
  const rewindTo = steps[Math.min(current, steps.length - 1)].time - 5000
  let index = Math.min(current, steps.length - 1)
  while (index > 0 && steps[index].time > rewindTo) index--
  return index
}

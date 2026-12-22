import { COPY } from './copy'
import { chordExercise, chordPart, createChordDetector, notesFor } from './chords'
import { rollSongIds, rollSongs } from './rollSongs'

it.each(rollSongIds)('covers the whole melody and joins sections without gaps for %s', id => {
  const song = rollSongs[id]
  const all = chordPart(id, 'both', 0)
  expect(all).toEqual(song.phrases.flatMap((_, i) => chordPart(id, 'both', i + 1)))
  const melody = song.phrases.flat()
  const last = melody[melody.length - 1]
  all.forEach((step, i) => {
    expect(step.duration).toBeGreaterThan(0)
    expect(step.time + step.duration).toBeCloseTo(all[i + 1]?.time ?? last.time + last.duration)
  })
})

it.each(rollSongIds)('has playable parts for both hands and aligned chord changes in %s', id => {
  const song = rollSongs[id]
  for (const language of ['sv', 'en'] as const) {
    expect(COPY[language][id].parts).toHaveLength(song.phrases.length + 1)
  }
  song.phrases.forEach((phrase, index) => {
    expect(phrase[0].time).toBeCloseTo(song.accompaniment[index][0][0] * song.beatUnit)
    for (const hand of ['left', 'right'] as const) {
      expect(phrase.some(step => step[hand] !== undefined)).toBe(true)
      expect(chordPart(id, hand, index + 1).length).toBeGreaterThan(0)
    }
    for (const step of phrase) {
      expect(step.finger).toBeGreaterThanOrEqual(1)
      expect(step.finger).toBeLessThanOrEqual(5)
      expect(step.duration).toBeGreaterThan(0)
    }
  })
})

function synth(notes: number[], rate: number) {
  return Float32Array.from({ length: 8192 }, (_, i) =>
    notes.reduce((sum, midi) => sum + 0.1 * Math.sin(i * 2 * Math.PI * 440 * 2 ** ((midi - 69) / 12) / rate), 0))
}

describe('Golden chord recognition', () => {
  it.each([44100, 48000])('separates all four pitches and rejects adjacent keys at %i Hz', rate => {
    const detect = createChordDetector(8192, rate)
    for (const step of chordExercise('both')) {
      const targets = notesFor(step).map(note => note.midi)
      const chord = synth(targets, rate)
      expect(detect(chord, targets)).toEqual([])
      expect(detect(chord, targets)).toEqual(targets)
      const wrong = synth(targets.map(n => n + 1), rate)
      expect(detect(wrong, targets)).toEqual([])
      const partial = synth(targets.slice(1), rate)
      detect(partial, targets)
      expect(detect(partial, targets)).toEqual(targets.slice(1))
      expect(detect(new Float32Array(8192), targets)).toEqual([])
    }
  })
})

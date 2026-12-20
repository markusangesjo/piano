import { describe, expect, it } from 'vitest'
import { createNoteAttackDetector } from './noteAttacks'

describe('note attacks', () => {
  it('waits for two frames and emits a held pitch once', () => {
    const detect = createNoteAttackDetector()
    expect(detect(36, 0.04, 0)).toBeNull()
    expect(detect(36, 0.13, 16)).toBe(36)
    for (let time = 32; time < 800; time += 16) {
      expect(detect(36, 0.1, time)).toBeNull()
    }
    expect(detect(36, 0.1, 960)).toBeNull()
  })

  it('ignores a single unstable frame and recognizes a changed pitch', () => {
    const detect = createNoteAttackDetector()
    detect(60, 0.1, 0)
    expect(detect(60, 0.1, 16)).toBe(60)
    expect(detect(67, 0.1, 32)).toBeNull()
    expect(detect(90, 0.1, 48)).toBeNull()
    expect(detect(90, 0.1, 64)).toBe(90)
  })

  it('recognizes a repeated note after release', () => {
    const detect = createNoteAttackDetector()
    detect(60, 0.1, 0)
    expect(detect(60, 0.1, 16)).toBe(60)
    expect(detect(null, 0, 40)).toBeNull()
    expect(detect(60, 0.1, 160)).toBeNull()
    expect(detect(60, 0.1, 176)).toBe(60)
  })

  it('recognizes a restrike over the decay without waiting for silence', () => {
    const detect = createNoteAttackDetector()
    detect(60, 0.05, 0)
    expect(detect(60, 0.1, 16)).toBe(60)
    expect(detect(60, 0.15, 32)).toBeNull()
    expect(detect(60, 0.08, 100)).toBeNull()
    expect(detect(60, 0.035, 160)).toBeNull()
    expect(detect(60, 0.04, 180)).toBeNull()
    expect(detect(60, 0.055, 200)).toBe(60)
    expect(detect(60, 0.15, 216)).toBeNull()
  })
})

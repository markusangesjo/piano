import { afterEach, describe, expect, it, vi } from 'vitest'
import { initialScore, saveScore, scoreNote } from './challenge'

describe('challenge scoring', () => {
  it('awards increasing points for a streak and caps the bonus', () => {
    const score = Array.from({ length: 7 }, () => true).reduce(scoreNote, initialScore)
    expect(score).toEqual({ hits: 7, misses: 0, streak: 7, bestStreak: 7, points: 900 })
    expect(initialScore.points).toBe(0)
  })

  it('resets the current streak after a miss and preserves the best streak', () => {
    const score = [true, true, false, true].reduce(scoreNote, initialScore)
    expect(score).toEqual({ hits: 3, misses: 1, streak: 1, bestStreak: 2, points: 310 })
  })
})

describe('challenge high score', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    localStorage.clear()
  })

  it('updates only the requested key and keeps its best score', () => {
    expect(saveScore('golden', { ...initialScore, points: 310 })).toBe(310)
    expect(saveScore('golden', { ...initialScore, points: 100 })).toBe(310)
    expect(saveScore('other', { ...initialScore, points: 200 })).toBe(200)
    expect(localStorage.getItem('golden')).toBe('310')
  })

  it('replaces a corrupt saved score', () => {
    localStorage.setItem('golden', 'Infinity')
    expect(saveScore('golden', { ...initialScore, points: 100 })).toBe(100)
    expect(localStorage.getItem('golden')).toBe('100')
  })

  it('returns the current score when storage is unavailable', () => {
    vi.stubGlobal('localStorage', undefined)
    expect(saveScore('golden', { ...initialScore, points: 100 })).toBe(100)
  })
})

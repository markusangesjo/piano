export type Score = {
  hits: number
  misses: number
  streak: number
  bestStreak: number
  points: number
}

export const initialScore: Score = {
  hits: 0,
  misses: 0,
  streak: 0,
  bestStreak: 0,
  points: 0,
}

export function scoreNote(score: Score, hit: boolean): Score {
  if (!hit) return { ...score, misses: score.misses + 1, streak: 0 }

  const streak = score.streak + 1
  const bonus = Math.min(50, (streak - 1) * 10)
  return {
    ...score,
    hits: score.hits + 1,
    streak,
    bestStreak: Math.max(score.bestStreak, streak),
    points: score.points + 100 + bonus,
  }
}

export function saveScore(key: string, score: Score): number {
  let highScore = score.points
  try {
    const storage = globalThis.localStorage
    const saved = Number(storage.getItem(key))
    if (Number.isSafeInteger(saved) && saved >= 0) highScore = Math.max(saved, highScore)
    storage.setItem(key, String(highScore))
  } catch {
    // Keep the result available when browser storage is disabled or full.
  }
  return highScore
}

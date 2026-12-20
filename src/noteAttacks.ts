const REATTACK_RATIO = 1.5
const REATTACK_MS = 110
const RELEASE_MS = 80

/** Returns a pitch on its attack, including a restrike over a decaying note. */
export function createNoteAttackDetector() {
  let candidate: number | null = null
  let candidateFrames = 0
  let sounding: number | null = null
  let lastSeen = -Infinity
  let lastAttack = -Infinity
  let trough = 0

  return (midi: number | null, rms: number, now: number): number | null => {
    // A slow frame on a busy phone is not evidence that the key was released.
    if ((midi === null || candidate === null) && now - lastSeen >= RELEASE_MS) sounding = null
    if (midi !== candidate) {
      candidate = midi
      candidateFrames = 0
    }
    candidateFrames += 1
    if (midi === null || candidateFrames < 2) return null

    lastSeen = now
    if (midi === sounding) {
      if (now - lastAttack < REATTACK_MS) {
        trough = rms
        return null
      }
      trough = Math.min(trough, rms)
      if (rms < REATTACK_RATIO * trough) return null
    }

    sounding = midi
    lastAttack = now
    trough = rms
    return midi
  }
}

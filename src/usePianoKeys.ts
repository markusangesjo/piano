import { useEffect, useRef, type ButtonHTMLAttributes } from 'react'
import { holdTone, playTone, resumeTouchAudio } from './audio'
import type { PianoKey } from './pitch'

// Each pointer owns one voice. Releasing a finger must not damp the other
// notes of a chord, even if the lesson has already moved to its next step.
export function usePianoKeys<T extends PianoKey | number>(onPlay: (pitch: T) => void, audible = true) {
  const voices = useRef(new Map<string, () => void>())

  useEffect(() => {
    const active = voices.current
    function releaseAll() {
      active.forEach(stop => stop())
      active.clear()
    }
    if (!audible) releaseAll()
    window.addEventListener('blur', releaseAll)
    window.addEventListener('pagehide', releaseAll)
    document.addEventListener('visibilitychange', releaseAll)
    return () => {
      window.removeEventListener('blur', releaseAll)
      window.removeEventListener('pagehide', releaseAll)
      document.removeEventListener('visibilitychange', releaseAll)
      releaseAll()
    }
  }, [audible])

  function release(id: string) {
    voices.current.get(id)?.()
    voices.current.delete(id)
  }

  function press(id: string, pitch: T) {
    release(id)
    if (audible) voices.current.set(id, holdTone(pitch))
    onPlay(pitch)
  }

  return (pitch: T): ButtonHTMLAttributes<HTMLButtonElement> => ({
    onPointerDown(event) {
      if (event.button !== 0) return
      event.currentTarget.setPointerCapture?.(event.pointerId)
      press(String(event.pointerId), pitch)
    },
    onPointerUp: event => release(String(event.pointerId)),
    onTouchEnd: resumeTouchAudio,
    onPointerCancel: event => release(String(event.pointerId)),
    onLostPointerCapture: event => release(String(event.pointerId)),
    onContextMenu: event => event.preventDefault(),
    onKeyDown(event) {
      if (event.key !== ' ' && event.key !== 'Enter') return
      event.preventDefault()
      if (!event.repeat) press(event.key, pitch)
    },
    onKeyUp(event) {
      release(event.key)
    },
    onBlur() {
      release(' ')
      release('Enter')
    },
    onClick(event) {
      // Assistive technology can activate a button without a pointer event.
      if (event.detail !== 0) return
      if (audible) void playTone(pitch)
      onPlay(pitch)
    },
  })
}

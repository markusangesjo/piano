import { useLayoutEffect, useMemo, useRef, type CSSProperties } from 'react'
import { TICK_MS, type GoldenStep as Step } from '../golden'
import { notesFor } from '../chords'
import { COPY } from '../copy'
import type { Language } from '../types'
import './SongRoll.css'

const HANDS = ['left', 'right'] as const
const NOTE_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B']
const MIDDLE_C = 60

const ROLL_COPY = {
  sv: { left: 'Vänster hand', right: 'Höger hand', now: 'Spela nu', keyboard: 'Pianoklaviatur', play: 'Spela', played: 'spelad' },
  en: { left: 'Left hand', right: 'Right hand', now: 'Play now', keyboard: 'Piano keyboard', play: 'Play', played: 'played' },
}

function pitchName(midi: number) {
  return `${NOTE_NAMES[midi % 12]}${Math.floor(midi / 12) - 1}`
}

function isBlack(midi: number) {
  return NOTE_NAMES[midi % 12].includes('♯')
}

function getKeys(steps: readonly Step[]) {
  const notes = steps.flatMap(step => notesFor(step).flatMap(note => [note.midi, step.thumbs[note.hand]]))
  const low = Math.min(MIDDLE_C, ...notes)
  const high = Math.max(MIDDLE_C, ...notes)
  const first = isBlack(low) ? low - 1 : low
  const last = isBlack(high) ? high + 1 : high
  let whiteCount = 0
  const keys = Array.from({ length: last - first + 1 }, (_, offset) => {
    const midi = first + offset
    const black = isBlack(midi)
    const center = black ? whiteCount : whiteCount++ + 0.5
    return { midi, black, center, label: pitchName(midi) }
  })

  return {
    whiteCount,
    keys: keys.map(key => ({ ...key, position: `${key.center * 100 / whiteCount}%` })),
  }
}

export function SongRoll({ steps, index, language, onPlay, playing, speed, hit, thumbs, graceMs, matched }: {
  steps: readonly Step[]
  index: number
  language: Language
  onPlay: (midi: number) => void
  playing: boolean
  speed: number
  graceMs: number
  matched: number[]
  hit?: boolean
  thumbs: boolean
}) {
  const belt = useRef<HTMLDivElement>(null)
  const previous = useRef({ steps, index, playing, graceMs })
  const current = steps[index]
  const chord = current.chord
  const activeNotes = notesFor(current)
  // One moving layer keeps all the bars aligned. In practice the next onset
  // is the stopping point. In timed modes it is the next clock boundary.
  useLayoutEffect(() => {
    const last = previous.current
    previous.current = { steps, index, playing, graceMs }
    const node = belt.current
    if (!node?.animate || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const offset = (ticks: number) => `translateY(calc(var(--tick) * ${ticks}))`
    if (graceMs) {
      const before = (current.time - steps[index - 1].time) / TICK_MS
      const after = (steps[index + 1].time - current.time) / TICK_MS
      const animation = node.animate([
        { transform: offset(-before) },
        { transform: offset(0), offset: (graceMs - 800) / graceMs, easing: 'ease-out' },
        { transform: offset(after) },
      ], { duration: graceMs, fill: 'forwards' })
      return () => animation.cancel()
    }
    const advancing = !playing && !last.playing && !last.graceMs && last.steps === steps && last.index + 1 === index
    if (!playing && !advancing) return
    const interval = playing ? (steps[index + 1]?.time ?? current.time + current.duration) - current.time
      : current.time - steps[index - 1].time
    const distance = interval / TICK_MS
    const animation = node.animate([
      { transform: offset(playing ? 0 : -distance) },
      { transform: offset(playing ? distance : 0) },
    ], { duration: playing ? interval / speed : Math.min(interval / speed, 1250), fill: 'forwards' })
    return () => animation.cancel()
  }, [steps, index, current, speed, playing, graceMs])
  const { keys, whiteCount } = useMemo(() => getKeys(steps), [steps])
  const copy = ROLL_COPY[language]
  const middleC = COPY[language].middleC
  const keyPositions = new Map(keys.map(key => [key.midi, key.position]))
  const hands = HANDS.filter(hand => steps.some(step => step[hand] !== undefined))
  const labels = COPY[language].golden
  const shift = steps.slice(index + 1, index + 4).find(step => hands.some(hand => step.thumbs[hand] !== current.thumbs[hand]))

  return (
    <div className="song-roll" data-hit={hit}>
      <div className="song-roll__cue" role="status" aria-atomic="true">
        <strong>{chord ? chord.name : copy.now}</strong>
        {chord ? chord.notes.map(({ midi, hand }) => (
          <span key={midi} className="song-roll__hand" data-hand={hand}>
            <b>{pitchName(midi)} {matched.includes(midi) && '✓'}</b>
          </span>
        )) : hands.map(hand => {
          const midi = current?.[hand]
          return (
            <span className="song-roll__hand" data-hand={hand} key={hand} hidden={midi === undefined}>
              {copy[hand]}
              {midi !== undefined && <b>{pitchName(midi)}</b>}
              {midi !== undefined && <span>{current.finger} · {COPY[language].golden.fingers[current.finger - 1]}</span>}
              {midi !== undefined && (current.hold ?? current.duration >= 3 * TICK_MS - 1) && <em>{labels.hold}</em>}
            </span>
          )
        })}
      </div>
      <div className="song-roll__instrument" data-dense={whiteCount > 11} style={{ '--white-count': whiteCount } as CSSProperties}>
        <div className="song-roll__track" aria-hidden="true">
          <div className="song-roll__belt" ref={belt}>
          {steps.slice(Math.max(0, index - 1), index + 16).map(step => {
            const distance = (step.time - current.time) / TICK_MS
            return (
              <div className="song-roll__row" data-current={distance === 0} key={step.time}
                style={{ bottom: `calc(var(--tick) * ${distance})`, height: `calc(var(--tick) * ${step.duration / TICK_MS})` }}>
                {notesFor(step).map(({ midi, hand, finger }) => {
                  return (
                    <span
                      className="song-roll__tile"
                      data-black={isBlack(midi)}
                      data-hand={hand}
                      key={midi}
                      style={{ left: `clamp(11px, ${keyPositions.get(midi)}, 100% - 11px)` }}
                    >
                      {pitchName(midi)}<small>{finger}</small>
                    </span>
                  )
                })}
              </div>
            )
          })}
          </div>
        </div>
        <div className="song-roll__keys" role="group" aria-label={copy.keyboard}>
          {keys.map(key => {
            const note = activeNotes.find(n => n.midi === key.midi)
            const hand = note?.hand
            const anchor = thumbs && hands.find(side => current.thumbs[side] === key.midi)
            const preview = thumbs && shift && hands.find(side => shift.thumbs[side] === key.midi)
            const thumb = anchor || preview
            return (
              <button
                type="button"
                className="song-roll__key"
                data-black={key.black}
                data-octave={key.midi % 12 === 0}
                data-hand={hand}
                key={key.midi}
                style={{ left: key.position }}
                aria-label={`${copy.play} ${key.label}${key.midi === MIDDLE_C ? `, ${middleC}` : ''}`}
                onPointerDown={event => {
                  if (chord && event.button === 0) onPlay(key.midi)
                }}
                onClick={event => {
                  if (!chord || event.detail === 0) onPlay(key.midi)
                }}
              >
                {key.midi === MIDDLE_C && <span className="song-roll__middle" aria-hidden="true" />}
                {thumb && <i aria-hidden="true" className="thumb-pin" data-hand={thumb}
                  data-preview={!anchor}>{labels.initials[thumb]}</i>}
                {note && <b className="key-finger">{matched.includes(key.midi) ? '✓' : note.finger}</b>}
                <span>{key.label}</span>
              </button>
            )
          })}
        </div>
        {thumbs && <div className="thumb-guide">
          {hands.map(hand => {
            const midi = current.thumbs[hand]
            const name = hand === 'left' ? labels.leftThumb : labels.rightThumb
            return <span key={hand} data-hand={hand}>
              <b>{name} · {pitchName(midi)}</b>
            </span>
          })}
          {shift && <strong role="status">{labels.move} {hands.filter(hand => shift.thumbs[hand] !== current.thumbs[hand])
            .map(hand => labels.initials[hand] + ' → ' + pitchName(shift.thumbs[hand])).join(' · ')}</strong>}
        </div>}
      </div>
    </div>
  )
}

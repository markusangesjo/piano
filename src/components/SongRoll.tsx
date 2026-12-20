import { useMemo, type CSSProperties } from 'react'
import { COPY } from '../copy'
import type { Language } from '../types'
import './SongRoll.css'

type Step = { left?: number; right?: number; finger: number }

const HANDS = ['left', 'right'] as const
const NOTE_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B']
const MIDDLE_C = 60
const VISIBLE_STEPS = 5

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
  const notes = steps.flatMap(step => HANDS.flatMap(hand => step[hand] ?? []))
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

export function SongRoll({ steps, index, language, onPlay, matched = [] }: {
  steps: readonly Step[]
  index: number
  language: Language
  onPlay: (midi: number) => void
  matched?: number[]
}) {
  const { keys, whiteCount } = useMemo(() => getKeys(steps), [steps])
  const copy = ROLL_COPY[language]
  const middleC = COPY[language].middleC
  const current = steps[index]
  const keyPositions = new Map(keys.map(key => [key.midi, key.position]))
  const hands = HANDS.filter(hand => steps.some(step => step[hand] !== undefined))

  return (
    <div className="song-roll">
      <div className="song-roll__cue" role="status" aria-atomic="true">
        {current && <strong>{copy.now}</strong>}
        {hands.map(hand => {
          const midi = current?.[hand]
          return (
            <span className="song-roll__hand" data-hand={hand} key={hand} hidden={midi === undefined}>
              {copy[hand]}
              {midi !== undefined && <b>{pitchName(midi)}</b>}
              {midi !== undefined && <span>{current.finger} · {COPY[language].golden.fingers[current.finger - 1]}</span>}
              {midi !== undefined && matched.includes(midi) && <span className="song-roll__played">{copy.played}</span>}
            </span>
          )
        })}
      </div>
      <div className="song-roll__instrument" data-dense={whiteCount > 11} style={{ '--white-count': whiteCount } as CSSProperties}>
        <div className="song-roll__track" aria-hidden="true">
          {Array.from({ length: VISIBLE_STEPS }, (_, row) => {
            const distance = VISIBLE_STEPS - 1 - row
            const step = steps[index + distance]
            return (
              <div className="song-roll__row" data-current={distance === 0} key={index + '-' + distance}>
                {hands.map(hand => {
                  const midi = step?.[hand]
                  if (midi === undefined) return null
                  const unison = step?.left === midi && step.right === midi
                  if (unison && hand === 'right') return null
                  return (
                    <span
                      className="song-roll__tile"
                      data-black={isBlack(midi)}
                      data-hand={unison ? 'both' : hand}
                      data-matched={distance === 0 && matched.includes(midi)}
                      key={hand}
                      style={{ left: `clamp(11px, ${keyPositions.get(midi)}, 100% - 11px)` }}
                    >
                      {pitchName(midi)}<small>{step.finger}</small>
                    </span>
                  )
                })}
              </div>
            )
          })}
        </div>
        <div className="song-roll__keys" role="group" aria-label={copy.keyboard}>
          {keys.map(key => {
            const left = current?.left === key.midi
            const right = current?.right === key.midi
            const hand = left && right ? 'both' : left ? 'left' : right ? 'right' : undefined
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
                onClick={() => onPlay(key.midi)}
              >
                {key.midi === MIDDLE_C && <span className="song-roll__middle" aria-hidden="true" />}
                {hand && <b className="key-finger">{current.finger}</b>}
                <span>{key.label}</span>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

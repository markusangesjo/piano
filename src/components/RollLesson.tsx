import { useEffect, useMemo, useRef, useState } from 'react'
import { playTone, resetAudioState } from '../audio'
import { COPY } from '../copy'
import { rewindIndex, type GoldenStep } from '../golden'
import { rollSongs, type RollSongId } from '../rollSongs'
import { midiToNoteLabel } from '../pitchDetector'
import type { Language } from '../types'
import { useMicrophone } from '../useMicrophone'
import { SongRoll } from './SongRoll'
import { chordPart, notesFor } from '../chords'
import { initialScore, saveScore, scoreNote, type Score } from '../challenge'

const hands = ['both', 'left', 'right'] as const
type Hand = typeof hands[number]
const modes = ['practice', 'beginner', 'challenge'] as const
type Mode = typeof modes[number]
const levels = ['easy', 'normal', 'hard'] as const
type Level = typeof levels[number]

function sound(step: GoldenStep, speed: number) {
  for (const note of notesFor(step)) void playTone(note.midi, step.duration / speed, step.chord ? 0.35 : 1)
}

export function RollLesson({ language, songId }: { language: Language; songId: RollSongId }) {
  const song = rollSongs[songId]
  const copy = COPY[language]
  const labels = { ...copy.golden, ...copy[songId] }
  const [part, setPart] = useState(0)
  const [shortExercise, setShortExercise] = useState(false)
  const [hand, setHand] = useState<Hand>('both')
  const [index, setIndex] = useState(0)
  const [miss, setMiss] = useState<number | null>(null)
  const [speed, setSpeed] = useState(0.6)
  const [level, setLevel] = useState<Level>('easy')
  const [chords, setChords] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [mode, setMode] = useState<Mode>('practice')
  const beginner = mode === 'beginner'
  const challenge = mode === 'challenge'
  const easy = level === 'easy'
  const hard = level === 'hard'
  const collected = useRef(new Set<number>())
  const completedChord = useRef<GoldenStep | null>(null)
  const [matched, setMatched] = useState<number[]>([])
  function clearChord() {
    collected.current.clear()
    completedChord.current = null
    setMatched([])
  }
  const [flow, setFlow] = useState<'ready' | 'moving' | 'waiting'>('ready')
  const [countdown, setCountdown] = useState<number | null>(null)
  const [score, setScore] = useState(initialScore)
  const [best, setBest] = useState(0)
  const [hit, setHit] = useState<boolean | undefined>()
  const judged = useRef<boolean | undefined>(undefined)
  const running = countdown === 0
  const busy = countdown !== null
  const recordKey = `note-nest:${songId}:${shortExercise ? -1 : part}:${hand}:${speed}:${level}:${chords ? 'chords' : 'melody'}`
  const [expanded, setExpanded] = useState(false)
  const [thumbs, setThumbs] = useState(true)
  const panel = useRef<HTMLElement>(null)
  const steps = useMemo(() => {
    if (chords) return chordPart(songId, hand, shortExercise ? -1 : part)
    const phrase = part ? song.phrases[part - 1] : song.phrases.flat()
    return phrase.filter(step => hand === 'both' || step[hand] !== undefined)
  }, [part, hand, chords, song, songId, shortExercise])
  const chord = steps[index]?.chord
  const chordTargets = useMemo(() => chord?.notes.map(note => note.midi), [chord])
  const complete = index >= steps.length
  const target = steps[index]?.left ?? steps[index]?.right
  const again = index > 0 && target === (steps[index - 1].left ?? steps[index - 1].right)
  const started = useRef(0)
  const holdMs = hard && !complete ? Math.min(600, steps[index].duration / speed * 0.4) : 0

  // Preview the melody at its original offsets above the quieter accompaniment.
  useEffect(() => {
    if (!playing || !chords || shortExercise || complete) return
    const step = steps[index]
    const timers = song.phrases.flat()
      .filter(note => note.time >= step.time - 0.01 && note.time < step.time + step.duration - 0.01)
      .map(note => window.setTimeout(() => sound(note, speed), (note.time - step.time) / speed))
    return () => timers.forEach(timer => window.clearTimeout(timer))
  }, [playing, chords, shortExercise, complete, steps, index, song, speed])

  function judge(correct: boolean) {
    if (judged.current !== true) {
      judged.current = correct
      setHit(correct)
    }
  }

  function onNote(midi: number, fromMic = false) {
    if (complete || (challenge && !running)) return
    const late = running && !easy && performance.now() - started.current > (hard ? 300 : 650) + (fromMic ? holdMs : 0)
    if (chordTargets) {
      // The microphone can deliver the whole chord in one frame. Once the easy
      // threshold is met the remaining notes still belong to the old chord.
      if (completedChord.current === steps[index]) return
      if (!chordTargets.includes(midi) || collected.current.has(midi)) return
      collected.current.add(midi)
      const required = chordTargets.length - (easy && fromMic && chordTargets.length >= 3 ? 1 : 0)
      if (collected.current.size >= required && challenge) {
        setMatched([...collected.current])
        judge(!late)
      } else if (collected.current.size >= required) {
        clearChord()
        completedChord.current = steps[index]
        if (beginner) setFlow('moving')
        setIndex(index + 1)
      } else setMatched([...collected.current])
      return
    }
    const matches = (note?: number) => note === midi ||
      (easy && fromMic && note !== undefined && [1, 12].includes(Math.abs(midi - note)))
    if (challenge) {
      judge(!late && matches(target))
      return
    }
    if (beginner) {
      // Allow one skipped note, never two. A player already on the following
      // key can continue without waiting for the grace period to expire.
      const next = steps[index + 1]
      const skip = !matches(target) && flow === 'moving' && next && matches(next.left ?? next.right)
      if (!skip && !matches(target)) return
      setFlow('moving')
      setIndex(index + (skip ? 2 : 1))
      return
    }
    if (!matches(target)) {
      setMiss(midi)
      return
    }
    setMiss(null)
    setIndex(index + 1)
  }

  const mic = useMicrophone({ complete, onNote: midi => onNote(midi, true), chordTargets, holdMs })
  const listening = mic.status === 'listening'
  const pending = mic.status === 'requesting'
  // Coast into the next cue, then wait indefinitely. Never skip the final note.
  const coast = beginner && flow === 'moving' && !playing && index < steps.length - 1
  const extraMs = easy ? 800 : hard ? 200 : 450
  const graceMs = coast ? (steps[index].time - steps[index - 1].time) / speed + extraMs : 0
  useEffect(() => {
    if (!graceMs) return
    const timer = window.setTimeout(() => {
      clearChord()
      setFlow('waiting')
      setIndex(index + 1)
    }, graceMs)
    return () => window.clearTimeout(timer)
  }, [graceMs, index])
  function finishAttempt(final: Score) {
    setScore(final)
    setBest(saveScore(recordKey, final))
    setCountdown(null)
    setIndex(steps.length)
  }

  useEffect(() => {
    if (!countdown) return
    const timer = window.setTimeout(() => setCountdown(countdown - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [countdown])

  useEffect(() => {
    if ((!playing && !running) || complete) return
    started.current = performance.now()
    const next = steps[index + 1]
    const delay = next ? next.time - steps[index].time : steps[index].duration
    const timer = window.setTimeout(() => {
      if (running) {
        clearChord()
        const updated = scoreNote(score, judged.current === true)
        judged.current = undefined
        setHit(undefined)
        if (!next) {
          setScore(updated)
          setBest(saveScore(recordKey, updated))
          setCountdown(null)
        } else setScore(updated)
      } else if (next) sound(next, speed)
      setIndex(index + 1)
    }, delay / speed)
    return () => window.clearTimeout(timer)
  }, [playing, running, complete, index, steps, speed, score, recordKey])

  useEffect(() => {
    function syncScreen() { setExpanded(document.fullscreenElement === panel.current) }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') setExpanded(false)
    }
    document.addEventListener('fullscreenchange', syncScreen)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('fullscreenchange', syncScreen)
      document.removeEventListener('keydown', escape)
    }
  }, [])

  function toggleScreen() {
    // Keep an in-app full-window layout on iOS versions without Fullscreen API support.
    setExpanded(!expanded)
    if (expanded) {
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
    } else {
      void panel.current?.requestFullscreen?.().catch(() => {})
    }
  }

  function togglePlayback() {
    clearChord()
    setFlow('ready')
    setMiss(null)
    if (playing) {
      void resetAudioState()
    } else if (target !== undefined) {
      mic.reset()
      sound(steps[index], speed)
    }
    setPlaying(!playing)
  }

  function restart() {
    clearChord()
    setFlow('ready')
    setScore(initialScore)
    setCountdown(null)
    setHit(undefined)
    judged.current = undefined
    setPlaying(false)
    void resetAudioState()
    mic.reset()
    setIndex(0)
    setMiss(null)
  }

  const status = {
    idle: labels.hint, requesting: copy.microphoneWaiting, listening: labels.listening,
    denied: copy.microphoneDenied, unsupported: copy.microphoneUnsupported,
    error: copy.microphoneError, completed: labels.complete,
  }[mic.status]
  const live = hit === undefined ? score : scoreNote(score, hit)
  const thumbButton = <button className="secondary thumb-toggle" aria-pressed={thumbs} onClick={() => setThumbs(!thumbs)}>{labels.thumbs}</button>
  const screenButton = <button className="secondary" onClick={toggleScreen}>{expanded ? labels.shrink : labels.expand}</button>

  return <section ref={panel} className={expanded ? 'page golden expanded' : 'page golden'}>
    {!expanded && <div className="golden-heading">
      <h1>{song.title} <small>{song.artist}</small></h1>
      <div className="golden-tools">
      {thumbButton}
      <select disabled={busy} aria-label={labels.section} value={chords && shortExercise ? -1 : part} onChange={event => {
        restart()
        const selected = Number(event.target.value)
        setShortExercise(selected === -1)
        if (selected !== -1) setPart(selected)
      }}>
        {labels.parts.map((name, i) => <option key={i} value={i}>{name}</option>)}
        {chords && <option value={-1}>{labels.shortExercise}</option>}
      </select>
      {screenButton}
      </div>
    </div>}
    <div className="quiz-card golden-card" data-chords={chords}>
      {!expanded && <>
        <div className="lesson-options">
          <label>{labels.material}<select disabled={busy} value={chords ? 'chords' : 'melody'} onChange={event => {
            restart(); setChords(event.target.value === 'chords'); setShortExercise(false)
          }}>
            <option value="melody">{labels.melody}</option><option value="chords">{labels.chords}</option>
          </select></label>
          <label>{labels.hands}<select disabled={busy} value={hand} onChange={event => {
            restart(); setHand(event.target.value as Hand)
          }}>{hands.map(value => <option key={value} value={value}>{labels[value]}</option>)}</select></label>
          <label>{labels.pacing}<select disabled={busy} value={mode} onChange={event => {
            restart(); setMode(event.target.value as Mode)
          }}>{modes.map(value => <option key={value} value={value}>{labels[value]}</option>)}</select></label>
          <label>{labels.level}<select disabled={busy} value={level} onChange={event => {
            restart(); setLevel(event.target.value as Level)
          }}>{levels.map(value => <option key={value} value={value}>{labels[value]}</option>)}</select></label>
        </div>
        <div className="level-note"><span>{chords ? labels.chordHelp[level] : labels.help[level]} {challenge && labels.timing[level]}</span>
          <strong>{Math.min(index + 1, steps.length)} / {steps.length}</strong>
        </div>
      </>}
      <progress aria-label={copy.progress} max={steps.length} value={index} />
      {complete && challenge ? <div className="practice-complete challenge-result" role="status">
        <h2>{labels.result}</h2>
        <strong>{score.points} {labels.points}</strong>
        <dl>{[[labels.hits, score.hits], [labels.misses, score.misses], [labels.longest, score.bestStreak], [labels.best, best]].map(([label, value]) =>
          <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      </div> : complete ? <div className="practice-complete" role="status">{playing ? labels.end : chords ? labels.chordsDone : beginner ? labels.beginnerDone : labels.complete}</div> : <>
        <SongRoll steps={steps} index={index} language={language} matched={matched} playing={playing || running} graceMs={graceMs} extraMs={extraMs} speed={speed} hit={hit} thumbs={thumbs} onPlay={midi => {
          setPlaying(false)
          // Avoid counting the speaker output as a second piano attack.
          if (!listening && !pending) void playTone(midi, chords ? 650 : midi === target ? steps[index].duration / speed : undefined)
          onNote(midi)
        }} />
        <p role="status" className="golden-feedback">
          {running ? <strong className="live-score" data-hit={hit}>{hit === true ? '✓ ' : hit === false ? '× ' : ''}{live.points} {labels.points} · {live.streak} {labels.streak}</strong> :
            countdown ? `${labels.ready} · ${countdown}` :
            playing ? chords ? labels.chordDemo : labels.demo : !listening && mic.status !== 'idle' ? status :
            challenge ? labels.rules :
            chords ? flow === 'waiting' ? labels.catchUp : hard && listening ? labels.chordHelp.hard : labels.chordHint :
            beginner ? flow === 'waiting' ? labels.catchUp : flow === 'ready' ? labels.beginnerHint : again ? labels.again : labels.flow :
            miss !== null ? `${midiToNoteLabel(miss)} · ${labels.retry}` : again ? labels.again : status}
        </p>
      </>}
      <div className="practice-actions">
        {!challenge && <button className="secondary" disabled={index === 0} aria-label={labels.back} onClick={() => {
          const back = rewindIndex(steps, index)
          clearChord()
          setFlow('ready')
          if (complete) mic.reset()
          setMiss(null)
          setIndex(back)
          if (playing) sound(steps[back], speed)
        }}>↶ 5 s</button>}
        {!complete && !busy && <>
          {!challenge && <button className="secondary" onClick={togglePlayback}>{playing ? labels.pause : labels.listen}</button>}
          <label className="golden-speed">
            <span>{labels.speed} <b>{Math.round(speed * 100)}%</b></span>
            <input type="range" min="0.5" max="1.25" step="0.05" value={speed}
              aria-label={labels.speed} aria-valuetext={Math.round(speed * 100) + '%'}
              onChange={event => setSpeed(Number(event.target.value))} />
          </label>
        </>}
        {!complete && !busy && <button className={challenge ? 'secondary' : 'primary'} onClick={() => {
          setFlow('ready')
          setPlaying(false)
          void resetAudioState()
          setMiss(null)
          if (listening || pending) mic.stop()
          else void mic.start()
        }}>{listening || pending ? copy.microphoneStop : copy.microphoneButton}</button>}
        {challenge && !complete && !busy && <button className="primary" disabled={pending} onClick={() => {
          void resetAudioState()
          setCountdown(3)
        }}>{labels.start}</button>}
        {busy && <button className="secondary" onClick={() => {
          finishAttempt(judged.current === undefined ? score : live)
        }}>{labels.finish}</button>}
        {(!challenge || complete) && <button className="secondary" onClick={restart}>{challenge ? labels.replay : labels.restart}</button>}
        {expanded && !complete && thumbButton}
        {expanded && screenButton}
      </div>
    </div>
    <p>{chords ? labels.chordGuide : labels.lengths} {labels.guide} <a href={song.source} target="_blank" rel="noreferrer">{labels.source}</a></p>
  </section>
}

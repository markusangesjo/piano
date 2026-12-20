import { useEffect, useMemo, useRef, useState } from 'react'
import { playTone, resetAudioState } from '../audio'
import { COPY } from '../copy'
import { GOLDEN, rewindIndex, type GoldenStep } from '../golden'
import { midiToNoteLabel } from '../pitchDetector'
import type { Language } from '../types'
import { useMicrophone } from '../useMicrophone'
import { SongRoll } from './SongRoll'
import { initialScore, saveScore, scoreNote, type Score } from '../challenge'

const hands = ['both', 'left', 'right'] as const
type Hand = typeof hands[number]

function sound(step: GoldenStep, speed: number) {
  void playTone(step.left ?? step.right!, step.duration / speed)
}

export function GoldenLesson({ language }: { language: Language }) {
  const copy = COPY[language]
  const labels = copy.golden
  const [part, setPart] = useState(0)
  const [hand, setHand] = useState<Hand>('both')
  const [index, setIndex] = useState(0)
  const [miss, setMiss] = useState<number | null>(null)
  const [speed, setSpeed] = useState(1)
  const [playing, setPlaying] = useState(false)
  const [challenge, setChallenge] = useState(false)
  const [countdown, setCountdown] = useState<number | null>(null)
  const [score, setScore] = useState(initialScore)
  const [best, setBest] = useState(0)
  const [hit, setHit] = useState<boolean | undefined>()
  const judged = useRef<boolean | undefined>(undefined)
  const running = countdown === 0
  const busy = countdown !== null
  const recordKey = `note-nest:golden:${part}:${hand}:${speed}`
  const [expanded, setExpanded] = useState(false)
  const [thumbs, setThumbs] = useState(true)
  const panel = useRef<HTMLElement>(null)
  const steps = useMemo(() => {
    const phrase = part ? GOLDEN[part - 1] : GOLDEN.flat()
    return phrase.filter(step => hand === 'both' || step[hand] !== undefined)
  }, [part, hand])
  const complete = index >= steps.length
  const target = steps[index]?.left ?? steps[index]?.right
  const again = index > 0 && target === (steps[index - 1].left ?? steps[index - 1].right)

  function onNote(midi: number) {
    if (challenge) {
      // Let a correct note replace a stray reading within the same beat.
      if (running && judged.current !== true) {
        judged.current = midi === target
        setHit(judged.current)
      }
      return
    }
    if (midi !== target) {
      setMiss(midi)
      return
    }
    setMiss(null)
    setIndex(index + 1)
  }

  const mic = useMicrophone({ complete, onNote })
  const listening = mic.status === 'listening'
  const pending = mic.status === 'requesting'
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
    const next = steps[index + 1]
    const delay = next ? next.time - steps[index].time : steps[index].duration
    const timer = window.setTimeout(() => {
      if (running) {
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

  return <section ref={panel} className={expanded ? 'page golden expanded' : 'page golden'}>
    <div className="golden-heading">
      <h1>Golden <small>HUNTR/X</small></h1>
      <div className="golden-tools">
      <button className="secondary thumb-toggle" aria-pressed={thumbs} onClick={() => setThumbs(!thumbs)}>{labels.thumbs}</button>
      <select disabled={busy} aria-label={labels.section} value={part} onChange={event => {
        restart()
        setPart(Number(event.target.value))
      }}>
        {labels.parts.map((name, i) => <option key={i} value={i}>{name}</option>)}
      </select>
      <button className="secondary" onClick={toggleScreen}>{expanded ? labels.shrink : labels.expand}</button>
      </div>
    </div>
    <div className="quiz-card golden-card">
      <div className="golden-heading">
        <div className="language-toggle">
          {[false, true].map(mode => <button key={String(mode)} disabled={busy} aria-pressed={challenge === mode}
            className={challenge === mode ? 'selected' : ''} onClick={() => {
              if (challenge !== mode) { restart(); setChallenge(mode) }
            }}>{mode ? labels.challenge : labels.practice}</button>)}
        </div>
        <div className="language-toggle" role="group" aria-label={labels.hands}>
          {hands.map(value => <button key={value} disabled={busy} aria-pressed={hand === value}
            className={hand === value ? 'selected' : ''} onClick={() => {
              if (value !== hand) { restart(); setHand(value) }
            }}>{labels[value]}</button>)}
        </div>
        <strong>{Math.min(index + 1, steps.length)} / {steps.length}</strong>
      </div>
      <progress aria-label={copy.progress} max={steps.length} value={index} />
      {complete && challenge ? <div className="practice-complete challenge-result" role="status">
        <h2>{labels.result}</h2>
        <strong>{score.points} {labels.points}</strong>
        <dl>{[[labels.hits, score.hits], [labels.misses, score.misses], [labels.longest, score.bestStreak], [labels.best, best]].map(([label, value]) =>
          <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      </div> : complete ? <div className="practice-complete" role="status">{playing ? labels.end : labels.complete}</div> : <>
        <SongRoll steps={steps} index={index} language={language} playing={playing || running} speed={speed} hit={hit} thumbs={thumbs} onPlay={midi => {
          setPlaying(false)
          // Avoid counting the speaker output as a second piano attack.
          if (!listening && !pending) void playTone(midi, midi === target ? steps[index].duration / speed : undefined)
          onNote(midi)
        }} />
        <p role="status" className="golden-feedback">
          {running ? <strong className="live-score" data-hit={hit}>{hit === true ? '✓ ' : hit === false ? '× ' : ''}{live.points} {labels.points} · {live.streak} {labels.streak}</strong> :
            countdown ? `${labels.ready} · ${countdown}` :
            playing ? labels.demo : !listening && mic.status !== 'idle' ? status :
            challenge ? labels.rules :
            miss !== null ? `${midiToNoteLabel(miss)} · ${labels.retry}` : again ? labels.again : status}
        </p>
      </>}
      <div className="practice-actions">
        {!challenge && <button className="secondary" disabled={index === 0} aria-label={labels.back} onClick={() => {
          const back = rewindIndex(steps, index)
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
      </div>
    </div>
    <p>{labels.lengths} {labels.guide} <a href="https://www.youtube.com/watch?v=o46zRIL4SRI" target="_blank" rel="noreferrer">{labels.source}</a></p>
  </section>
}

import { useEffect, useMemo, useRef, useState } from 'react'
import { playTone, resetAudioState } from '../audio'
import { COPY } from '../copy'
import { GOLDEN, rewindIndex } from '../golden'
import { midiToNoteLabel } from '../pitchDetector'
import type { Language } from '../types'
import { useMicrophone } from '../useMicrophone'
import { SongRoll } from './SongRoll'

const hands = ['both', 'left', 'right'] as const
type Hand = typeof hands[number]

export function GoldenLesson({ language }: { language: Language }) {
  const copy = COPY[language]
  const labels = copy.golden
  const [part, setPart] = useState(0)
  const [hand, setHand] = useState<Hand>('both')
  const [index, setIndex] = useState(0)
  const [miss, setMiss] = useState<number | null>(null)
  const [speed, setSpeed] = useState(1)
  const [playing, setPlaying] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const panel = useRef<HTMLElement>(null)
  const steps = useMemo(() => {
    const phrase = part ? GOLDEN[part - 1] : GOLDEN.flat()
    return phrase.filter(step => hand === 'both' || step[hand] !== undefined)
  }, [part, hand])
  const complete = index >= steps.length
  const target = steps[index]?.left ?? steps[index]?.right
  const again = index > 0 && target === (steps[index - 1].left ?? steps[index - 1].right)

  function onNote(midi: number) {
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
  useEffect(() => {
    if (!playing || complete) return
    const next = steps[index + 1]
    const delay = next ? next.time - steps[index].time : 900
    const timer = window.setTimeout(() => {
      if (next) void playTone(next.left ?? next.right!)
      setIndex(index + 1)
    }, delay / speed)
    return () => window.clearTimeout(timer)
  }, [playing, complete, index, steps, speed])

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
      void playTone(target)
    }
    setPlaying(!playing)
  }

  function restart() {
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

  return <section ref={panel} className={expanded ? 'page golden expanded' : 'page golden'}>
    <div className="golden-heading">
      <h1>Golden <small>HUNTR/X</small></h1>
      <div className="golden-tools">
      <select aria-label={labels.section} value={part} onChange={event => {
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
        <div className="language-toggle" role="group" aria-label={labels.hands}>
          {hands.map(value => <button key={value} aria-pressed={hand === value}
            className={hand === value ? 'selected' : ''} onClick={() => {
              if (value !== hand) { restart(); setHand(value) }
            }}>{labels[value]}</button>)}
        </div>
        <strong>{Math.min(index + 1, steps.length)} / {steps.length}</strong>
      </div>
      <progress aria-label={copy.progress} max={steps.length} value={index} />
      {complete ? <div className="practice-complete" role="status">{playing ? labels.end : labels.complete}</div> : <>
        <SongRoll steps={steps} index={index} language={language} onPlay={midi => {
          setPlaying(false)
          // Avoid counting the speaker output as a second piano attack.
          if (!listening && !pending) void playTone(midi)
          onNote(midi)
        }} />
        <p role="status" className="golden-feedback">
          {playing ? labels.demo : !listening && mic.status !== 'idle' ? status :
            miss !== null ? `${midiToNoteLabel(miss)} · ${labels.retry}` : again ? labels.again : status}
        </p>
      </>}
      <div className="practice-actions">
        <button className="secondary" disabled={index === 0} aria-label={labels.back} onClick={() => {
          const back = rewindIndex(steps, index)
          if (complete) mic.reset()
          setMiss(null)
          setIndex(back)
          if (playing) void playTone(steps[back].left ?? steps[back].right!)
        }}>↶ 5 s</button>
        {!complete && <>
          <button className="secondary" onClick={togglePlayback}>{playing ? labels.pause : labels.listen}</button>
          <label className="golden-speed">
            <span>{labels.speed} <b>{Math.round(speed * 100)}%</b></span>
            <input type="range" min="0.5" max="1.25" step="0.05" value={speed}
              aria-label={labels.speed} aria-valuetext={Math.round(speed * 100) + '%'}
              onChange={event => setSpeed(Number(event.target.value))} />
          </label>
        </>}
        {!complete && <button className="primary" onClick={() => {
          setPlaying(false)
          void resetAudioState()
          setMiss(null)
          if (listening || pending) mic.stop()
          else void mic.start()
        }}>{listening || pending ? copy.microphoneStop : copy.microphoneButton}</button>}
        <button className="secondary" onClick={restart}>{labels.restart}</button>
      </div>
    </div>
    <p>{labels.guide} <a href="https://www.youtube.com/watch?v=o46zRIL4SRI" target="_blank" rel="noreferrer">{labels.source}</a></p>
  </section>
}

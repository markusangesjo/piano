import { fireEvent, render } from '@testing-library/react'
import { vi } from 'vitest'
import { holdTone, playTone } from './audio'
import { usePianoKeys } from './usePianoKeys'

vi.mock('./audio', () => ({ holdTone: vi.fn(), playTone: vi.fn(), resumeTouchAudio: vi.fn() }))

function Keys() {
  const bind = usePianoKeys(() => {})
  return <><button {...bind(60)}>C</button><button {...bind(64)}>E</button></>
}

function pointer(target: HTMLElement, type: string, pointerId: number) {
  fireEvent(target, Object.assign(new MouseEvent(type, { bubbles: true }), { pointerId }))
}

it('releases fingers independently and ignores the click after pointer up', () => {
  const c = vi.fn()
  const e = vi.fn()
  vi.mocked(holdTone).mockReturnValueOnce(c).mockReturnValueOnce(e)
  const keys = render(<Keys />)
  pointer(keys.getByText('C'), 'pointerdown', 1)
  pointer(keys.getByText('E'), 'pointerdown', 2)
  pointer(keys.getByText('C'), 'pointerup', 1)
  fireEvent.click(keys.getByText('C'), { detail: 1 })
  expect(playTone).not.toHaveBeenCalled()
  expect(c).toHaveBeenCalledTimes(1)
  expect(e).not.toHaveBeenCalled()
  pointer(keys.getByText('E'), 'pointercancel', 2)
  pointer(keys.getByText('E'), 'lostpointercapture', 2)
  expect(e).toHaveBeenCalledTimes(1)
})

it('damps held notes on interruption or leaving the keyboard', () => {
  const stop = vi.fn()
  vi.mocked(holdTone).mockReturnValue(stop)
  const keys = render(<Keys />)
  pointer(keys.getByText('C'), 'pointerdown', 1)
  fireEvent.blur(window)
  expect(stop).toHaveBeenCalledTimes(1)
  pointer(keys.getByText('E'), 'pointerdown', 2)
  keys.unmount()
  expect(stop).toHaveBeenCalledTimes(2)
})

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MAX_ZOOM, MIN_ZOOM, ZoomControls, clampZoom } from './ZoomControls'

describe('ZoomControls', () => {
  it('clamps zoom to the supported range', () => {
    expect(clampZoom(0.1)).toBe(MIN_ZOOM)
    expect(clampZoom(3)).toBe(MAX_ZOOM)
    expect(clampZoom(1.25)).toBe(1.25)
  })

  it('emits zoom changes and reset', async () => {
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<ZoomControls zoom={1} onChange={onChange} />)

    await user.click(screen.getByRole('button', { name: 'Zoom in' }))
    expect(onChange).toHaveBeenCalledWith(1.25)
    await user.click(screen.getAllByRole('button', { name: 'Reset zoom' })[0])
    expect(onChange).toHaveBeenLastCalledWith(1)
  })

  it('disables controls at their bounds', () => {
    const { rerender } = render(<ZoomControls zoom={MIN_ZOOM} onChange={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'Zoom out' })).toBeDisabled()
    rerender(<ZoomControls zoom={MAX_ZOOM} onChange={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'Zoom in' })).toBeDisabled()
  })
})

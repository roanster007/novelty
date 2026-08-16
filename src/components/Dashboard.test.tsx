import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Dashboard } from './Dashboard'

describe('Dashboard', () => {
  it('opens the native picker and presents picker errors', async () => {
    const onOpen = vi.fn()
    const { rerender } = render(<Dashboard error={null} onOpen={onOpen} />)

    await userEvent.click(screen.getByRole('button', { name: /open pdf/i }))
    expect(onOpen).toHaveBeenCalledOnce()

    rerender(<Dashboard error="Permission denied" onOpen={onOpen} />)
    expect(screen.getByRole('alert')).toHaveTextContent('Permission denied')
  })
})

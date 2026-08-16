import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ChatPanel } from './ChatPanel'

describe('ChatPanel', () => {
  afterEach(() => delete window.noveltyChat)

  it('submits user messages on Enter and rejects blank messages', async () => {
    const user = userEvent.setup()
    render(<ChatPanel />)
    const composer = screen.getByRole('textbox', { name: 'Message' })

    expect(window.noveltyChat?.submit('   ')).toBe(false)
    await user.type(composer, 'A useful note{enter}')

    expect(screen.getByText('A useful note')).toBeInTheDocument()
    expect(screen.getByText('You')).toBeInTheDocument()
    expect(composer).toHaveValue('')
  })

  it('uses Shift+Enter for a newline', async () => {
    const user = userEvent.setup()
    render(<ChatPanel />)
    const composer = screen.getByRole('textbox', { name: 'Message' })

    await user.type(composer, 'first{shift>}{enter}{/shift}second')
    expect(composer).toHaveValue('first\nsecond')
    expect(screen.queryByText('first')).not.toBeInTheDocument()
  })

  it('renders assistant messages on the left through the public API', () => {
    render(<ChatPanel />)

    act(() => {
      expect(window.noveltyChat?.appendAssistantMessage('An assistant response')).toBe(true)
    })

    const message = screen.getByText('An assistant response')
    expect(message.closest('.message-row')).toHaveClass('message-row--assistant')
    expect(screen.getByText('Novelty')).toBeInTheDocument()
  })
})

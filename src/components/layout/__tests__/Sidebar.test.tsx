import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import { MobileHeader } from '../Sidebar'

vi.mock('@/auth/AuthContext', () => ({ useAuth: () => ({ adminInfo: null, logout: vi.fn() }) }))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('closes the mobile modal at the desktop breakpoint and can reopen after returning to mobile', async () => {
  const listeners = new Set<(event: { matches: boolean }) => void>()
  const media = {
    matches: false,
    addEventListener: (_event: string, callback: (event: { matches: boolean }) => void) =>
      listeners.add(callback),
    removeEventListener: (_event: string, callback: (event: { matches: boolean }) => void) =>
      listeners.delete(callback),
  }
  vi.stubGlobal('matchMedia', () => media)
  render(
    <MemoryRouter>
      <MobileHeader />
    </MemoryRouter>,
  )
  const trigger = screen.getByRole('button', { name: '開啟導覽選單' })
  fireEvent.click(trigger)
  expect(await screen.findByRole('dialog', { name: '管理導覽' })).toBeInTheDocument()
  act(() => {
    media.matches = true
    for (const listener of listeners) listener({ matches: true })
  })
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(document.body).not.toHaveStyle({ pointerEvents: 'none' })
  act(() => {
    media.matches = false
    for (const listener of listeners) listener({ matches: false })
  })
  fireEvent.click(trigger)
  expect(await screen.findByRole('dialog', { name: '管理導覽' })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: '隱藏側邊欄' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
})

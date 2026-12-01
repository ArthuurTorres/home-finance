// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'

const { fetchMyHouseholdMock, fetchMembersMock } = vi.hoisted(() => ({
  fetchMyHouseholdMock: vi.fn(),
  fetchMembersMock: vi.fn(),
}))

vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'u-1', email: 'arthur@exemplo.com', user_metadata: { display_name: 'Arthur' } },
    session: null,
    loading: false,
    signInWithEmail: vi.fn(),
    signUpWithEmail: vi.fn(),
    sendEmailValidation: vi.fn(),
    verifyEmailCode: vi.fn(),
    signOut: vi.fn(),
  }),
}))

vi.mock('../../lib/household', () => ({
  createHousehold: vi.fn(),
  fetchHouseholdMembers: fetchMembersMock,
  fetchMyHousehold: fetchMyHouseholdMock,
  joinHousehold: vi.fn(),
  leaveHousehold: vi.fn(),
  removeHouseholdMember: vi.fn(),
  renameHousehold: vi.fn(),
  transferOwnership: vi.fn(),
}))

const { HouseholdManager } = await import('./HouseholdManager')

beforeEach(() => {
  fetchMyHouseholdMock.mockResolvedValue({
    id: 'h-1',
    name: 'Minha casa',
    invite_code: 'ABC123',
    owner_id: 'u-1',
    owner_name: 'Arthur',
  })
  fetchMembersMock.mockResolvedValue([
    { user_id: 'u-1', role: 'owner', joined_at: '2026-01-01', display_name: 'Arthur', email: null },
  ])
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('HouseholdManager — foco no input do apelido', () => {
  it('mantém o foco no campo Apelido da casa enquanto o usuário digita', async () => {
    render(<HouseholdManager isOpen onClose={() => {}} />)

    const input = await screen.findByLabelText('Apelido da casa')
    input.focus()
    expect(document.activeElement).toBe(input)

    fireEvent.change(input, { target: { value: 'C' } })
    await new Promise((r) => setTimeout(r, 30))
    fireEvent.change(input, { target: { value: 'Ca' } })
    await new Promise((r) => setTimeout(r, 30))
    fireEvent.change(input, { target: { value: 'Casarão' } })
    await new Promise((r) => setTimeout(r, 30))

    await waitFor(() => {
      expect((input as HTMLInputElement).value).toBe('Casarão')
      expect(document.activeElement).toBe(input)
    })
  })
})

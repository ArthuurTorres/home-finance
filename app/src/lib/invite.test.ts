// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'

const { rpcMock } = vi.hoisted(() => ({
  rpcMock: vi.fn(),
}))

vi.mock('./supabase', () => ({
  supabase: {
    rpc: rpcMock,
  },
}))

const {
  buildInviteLink,
  clearPendingInvite,
  fetchInvitePreview,
  getPendingInvite,
  hasCustomHouseName,
  resolveHouseholdDisplayName,
} = await import('./invite')

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  rpcMock.mockReset()
  window.history.replaceState({}, '', '/')
})

describe('invite helpers', () => {
  it('monta o link com código normalizado e nome da residência', () => {
    expect(buildInviteLink('4f7k2a', 'Casa Torres', 'https://app.casa.test')).toBe(
      'https://app.casa.test/?join=4F7K2A&house=Casa+Torres'
    )
  })

  it('captura ?join e ?house da URL de forma síncrona e limpa os parâmetros', () => {
    window.history.replaceState({}, '', '/?join=ab12cd&house=Casa%20do%20Arthur')

    const invite = getPendingInvite()

    expect(invite?.code).toBe('AB12CD')
    expect(invite?.houseName).toBe('Casa do Arthur')
    expect(window.location.search).toBe('')
    expect(getPendingInvite()?.houseName).toBe('Casa do Arthur')
  })

  it('migra a chave legada pendingJoinCode do sessionStorage para localStorage', () => {
    sessionStorage.setItem('pendingJoinCode', 'xyz789')

    const invite = getPendingInvite()

    expect(invite?.code).toBe('XYZ789')
    expect(sessionStorage.getItem('pendingJoinCode')).toBeNull()

    clearPendingInvite()
    expect(getPendingInvite()).toBeNull()
  })

  it('retorna prévia da residência quando a RPC responde e null quando falha', async () => {
    rpcMock.mockResolvedValueOnce({
      data: [{ id: 'h-1', name: 'Casa da Família', member_count: 3 }],
      error: null,
    })

    const preview = await fetchInvitePreview('4f7k2a')
    expect(preview).toEqual({ id: 'h-1', name: 'Casa da Família', memberCount: 3 })

    rpcMock.mockResolvedValueOnce({ data: null, error: { message: 'function not found' } })
    expect(await fetchInvitePreview('4f7k2a')).toBeNull()
  })

  it('usa apelido personalizado quando existir ou "Casa do <usuário>" quando for padrão/vazio', () => {
    expect(hasCustomHouseName('Minha casa')).toBe(false)
    expect(hasCustomHouseName('Apê 402')).toBe(true)

    expect(resolveHouseholdDisplayName('Minha casa', 'Arthur')).toBe('Casa do Arthur')
    expect(resolveHouseholdDisplayName('', 'Maria')).toBe('Casa do Maria')
    expect(resolveHouseholdDisplayName('Apê 402', 'Arthur')).toBe('Apê 402')
    expect(resolveHouseholdDisplayName(null, null)).toBe('Minha casa')
  })
})

// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'

const { signInMock, signUpMock, sendValidationMock, verifyCodeMock, signInWithPasswordMock, rpcMock } = vi.hoisted(() => ({
  signInMock: vi.fn(),
  signUpMock: vi.fn(),
  sendValidationMock: vi.fn(),
  verifyCodeMock: vi.fn(),
  signInWithPasswordMock: vi.fn(),
  rpcMock: vi.fn(),
}))

vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: null,
    session: null,
    loading: false,
    signInWithEmail: signInMock,
    signUpWithEmail: signUpMock,
    sendEmailValidation: sendValidationMock,
    verifyEmailCode: verifyCodeMock,
    signOut: vi.fn(),
  }),
}))

vi.mock('../../lib/supabase', () => ({
  supabase: {
    auth: {
      signInWithPassword: signInWithPasswordMock,
    },
    rpc: rpcMock,
  },
}))

const { LoginScreen } = await import('./LoginScreen')

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  signInMock.mockReset()
  signUpMock.mockReset()
  sendValidationMock.mockReset()
  verifyCodeMock.mockReset()
  signInWithPasswordMock.mockReset()
  rpcMock.mockReset()
  rpcMock.mockResolvedValue({ data: null, error: null })
  sendValidationMock.mockResolvedValue({ error: null })
  verifyCodeMock.mockResolvedValue({ error: null })
  window.history.replaceState({}, '', '/')
})

afterEach(() => {
  cleanup()
})

describe('LoginScreen — recepção de convite', () => {
  it('recepciona a pessoa convidada informando o nome da residência logo na entrada', () => {
    window.history.replaceState({}, '', '/?join=4F7K2A&house=Casa%20Torres')

    render(<LoginScreen />)

    expect(screen.getByText('Você foi convidado para Casa Torres')).toBeTruthy()
    expect(screen.getByText('4F7K2A')).toBeTruthy()
    expect(
      screen.getByText(/Você vai fazer parte desta residência para organizar/i)
    ).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Aceitar convite e continuar' })).toBeTruthy()
  })

  it('atualiza o nome da residência via RPC e permite criar conta com senha ao aceitar convite', async () => {
    rpcMock.mockResolvedValueOnce({
      data: [{ id: 'h-1', name: 'Residência Vila Nova', member_count: 2 }],
      error: null,
    })
    signInWithPasswordMock.mockResolvedValueOnce({
      data: { user: null },
      error: { message: 'User not found' },
    })
    signUpMock.mockResolvedValueOnce({ error: null, needsEmailConfirmation: true })

    window.history.replaceState({}, '', '/?join=7M9P3Q')
    render(<LoginScreen />)

    await waitFor(() => {
      expect(screen.getByText('Você foi convidado para Residência Vila Nova')).toBeTruthy()
      expect(screen.getByText('2 integrantes na casa')).toBeTruthy()
    })

    fireEvent.click(screen.getByRole('button', { name: 'Aceitar convite e continuar' }))
    fireEvent.change(screen.getByLabelText('E-mail ou telefone'), {
      target: { value: 'convidada@exemplo.com' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))

    await waitFor(() => {
      expect(screen.getByText('Valide seu e-mail')).toBeTruthy()
      expect(sendValidationMock).toHaveBeenCalledWith('convidada@exemplo.com', undefined)
    })

    fireEvent.click(screen.getByRole('button', { name: 'Prefiro criar uma senha agora' }))

    await waitFor(() => {
      expect(screen.getByText('Entre em Residência Vila Nova')).toBeTruthy()
    })

    // Passo 1 do cadastro: escolher o nome primeiro
    fireEvent.change(screen.getByLabelText('Seu nome'), { target: { value: 'Ana' } })
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))

    // Passo 2 do cadastro: criar a senha sem perder foco
    await waitFor(() => {
      expect(screen.getByText('Olá, Ana!')).toBeTruthy()
      expect(screen.getByLabelText('Crie uma senha')).toBeTruthy()
    })
    const pwInput = screen.getByLabelText('Crie uma senha')
    fireEvent.change(pwInput, { target: { value: 'segredo123' } })
    expect(document.activeElement).toBe(pwInput)
    fireEvent.click(screen.getByRole('button', { name: 'Criar conta e entrar na casa' }))

    await waitFor(() => {
      expect(signUpMock).toHaveBeenCalledWith('convidada@exemplo.com', 'segredo123', 'Ana')
      expect(screen.getByRole('status').textContent).toContain('Residência Vila Nova')
    })
  })

  it('envia validação automática quando check_email_registered retorna false e valida o código OTP', async () => {
    rpcMock.mockImplementation((fn: string) => {
      if (fn === 'check_email_registered') {
        return Promise.resolve({ data: false, error: null })
      }
      return Promise.resolve({ data: null, error: null })
    })

    render(<LoginScreen />)

    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))
    fireEvent.change(screen.getByLabelText('E-mail ou telefone'), {
      target: { value: 'novo@exemplo.com' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))

    await waitFor(() => {
      expect(sendValidationMock).toHaveBeenCalledWith('novo@exemplo.com', undefined)
      expect(screen.getByText('Valide seu e-mail')).toBeTruthy()
    })

    fireEvent.change(screen.getByLabelText('Código de validação'), {
      target: { value: '123456' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Validar e entrar' }))

    await waitFor(() => {
      expect(verifyCodeMock).toHaveBeenCalledWith('novo@exemplo.com', '123456')
    })
  })

  it('quando check_email_registered falha, direciona o convidado para validação sem cair em Invalid login credentials', async () => {
    rpcMock.mockImplementation((fn: string) => {
      if (fn === 'preview_household_invite') {
        return Promise.resolve({
          data: [{ id: 'h-1', name: 'Casa Verde', member_count: 2 }],
          error: null,
        })
      }
      return Promise.resolve({ data: null, error: { message: 'function not found' } })
    })

    window.history.replaceState({}, '', '/?join=8Q2K1A')
    render(<LoginScreen />)

    fireEvent.click(screen.getByRole('button', { name: 'Aceitar convite e continuar' }))
    fireEvent.change(screen.getByLabelText('E-mail ou telefone'), {
      target: { value: 'convidado@exemplo.com' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))

    await waitFor(() => {
      expect(sendValidationMock).toHaveBeenCalledWith('convidado@exemplo.com', undefined)
      expect(screen.getByText('Valide seu e-mail')).toBeTruthy()
      expect(screen.getByRole('button', { name: 'Já tenho senha — entrar com minha senha' })).toBeTruthy()
    })
  })

  it('traduz "Invalid login credentials" ao tentar entrar com senha inválida ou conta criada por código', async () => {
    rpcMock.mockImplementation((fn: string) => {
      if (fn === 'check_email_registered') {
        return Promise.resolve({ data: true, error: null })
      }
      return Promise.resolve({ data: null, error: null })
    })
    signInMock.mockResolvedValueOnce({ error: new Error('Invalid login credentials') })

    render(<LoginScreen />)

    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))
    fireEvent.change(screen.getByLabelText('E-mail ou telefone'), {
      target: { value: 'membro@exemplo.com' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))

    await waitFor(() => {
      expect(screen.getByLabelText('Senha')).toBeTruthy()
    })

    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'errada123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Entrar na casa' }))

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('E-mail ou senha incorretos')
    })
  })

  it('permite ir direto para criar conta com senha mesmo quando o envio de e-mail atinge rate limit', async () => {
    sendValidationMock.mockResolvedValueOnce({
      error: new Error('Email rate limit exceeded'),
    })

    render(<LoginScreen />)

    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))
    fireEvent.change(screen.getByLabelText('E-mail ou telefone'), {
      target: { value: 'bloqueado@exemplo.com' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('Muitos envios seguidos')
    })

    fireEvent.click(screen.getByRole('button', { name: 'Criar conta com senha' }))

    expect(screen.getByLabelText('Seu nome')).toBeTruthy()
  })
})

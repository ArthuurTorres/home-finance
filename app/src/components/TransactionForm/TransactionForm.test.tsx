// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { useExpenseStore } from '../../store/useExpenseStore'
import { TransactionForm } from './TransactionForm'

beforeEach(() => {
  useExpenseStore.setState({
    categories: ['Alimentação', 'Moradia'],
    categoryTypes: { Alimentação: 'expense', Moradia: 'expense' },
    categoryIcons: {},
    banks: [{ id: 'nubank', name: 'Nubank', color: '#8A05BE' }],
    cards: [{ id: 'card-1', name: 'Nubank', color: '#8A05BE' }],
    members: [],
    expenses: [],
    editingId: null,
  })
})

afterEach(() => {
  cleanup()
})

describe('TransactionForm — categorias por tipo, criação inline e remoção de toggles', () => {
  it('não exibe os menus "Conta paga" e "Despesa fixa" dentro do formulário de despesa', () => {
    render(<TransactionForm />)

    fireEvent.click(screen.getByRole('button', { name: 'Despesa variável' }))

    expect(screen.queryByLabelText(/Conta paga/i)).toBeNull()
    expect(screen.queryByLabelText(/Despesa fixa/i)).toBeNull()
    expect(screen.getByRole('button', { name: 'Alimentação' })).toBeTruthy()
  })

  it('separa categorias de receita e permite criar categoria inline quando não há nenhuma', () => {
    render(<TransactionForm />)

    fireEvent.click(screen.getByRole('button', { name: 'Receita' }))

    expect(screen.queryByRole('button', { name: 'Alimentação' })).toBeNull()
    expect(screen.getByRole('alert').textContent).toContain('Nenhuma categoria de receita')

    fireEvent.change(screen.getByLabelText('Nome da nova categoria'), {
      target: { value: 'Consultoria' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Criar e anexar' }))

    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByRole('button', { name: 'Consultoria' })).toBeTruthy()
    expect(useExpenseStore.getState().categoryTypes['Consultoria']).toBe('income')
  })

  it('oculta "Quem pagou?" e "Forma de pagamento" ao registrar despesa fixa (definidos só ao pagar)', () => {
    useExpenseStore.setState({
      activeScope: 'house',
      members: [
        {
          id: '11111111-1111-4111-8111-111111111111',
          name: 'Arthur',
          color: '#f97316',
          avatar: 'male-1',
        },
      ],
    })

    render(<TransactionForm />)

    fireEvent.click(screen.getByRole('button', { name: 'Despesa fixa' }))

    expect(screen.queryByText('Quem pagou?')).toBeNull()
    expect(screen.queryByText('Forma de pagamento')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Selecionar Dinheiro, PIX ou Débito' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Selecionar cartão Nubank' })).toBeNull()
    expect(screen.getByText(/ao clicar em/i)).toBeTruthy()
  })

  it('remove a opção "Quem pode ver?" e atribui o usuário automaticamente como responsável no espaço Pessoal', () => {
    useExpenseStore.setState({
      activeScope: 'personal',
      activeMemberId: '11111111-1111-4111-8111-111111111111',
      members: [
        {
          id: '11111111-1111-4111-8111-111111111111',
          name: 'Arthur',
          color: '#f97316',
          avatar: 'male-1',
        },
      ],
    })

    render(<TransactionForm />)
    fireEvent.click(screen.getByRole('button', { name: 'Despesa variável' }))

    expect(screen.queryByText('Quem pode ver?')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Sem responsável' })).toBeNull()
    expect(screen.getByText('Arthur')).toBeTruthy()
    expect(screen.getByText(/automático no Pessoal/i)).toBeTruthy()
  })

  it('mantém 1.000 e 10.000 como milhares em pt-BR (sem virar R$ 1,00) e permite editar receita', () => {
    useExpenseStore.setState({
      categories: ['Salário'],
      categoryTypes: { Salário: 'income' },
      banks: [{ id: 'nubank', name: 'Nubank', color: '#8A05BE' }],
      expenses: [],
    })

    render(<TransactionForm />)
    fireEvent.click(screen.getByRole('button', { name: 'Receita' }))

    const amountInput = screen.getByLabelText('Valor recebido') as HTMLInputElement
    fireEvent.change(amountInput, { target: { value: '1.000' } })
    expect(amountInput.value).toBe('1.000')

    fireEvent.change(amountInput, { target: { value: '1.0000' } })
    expect(amountInput.value).toBe('10.000')

    fireEvent.change(amountInput, { target: { value: '1.000' } })
    fireEvent.change(screen.getByLabelText('Descrição'), { target: { value: 'Freela' } })
    fireEvent.click(screen.getByRole('button', { name: 'Selecionar banco Nubank' }))
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar Receita' }))

    const saved = useExpenseStore.getState().expenses[0]
    expect(saved.amount).toBe(100000)
    expect(saved.type).toBe('income')
  })

  it('permite registrar salário dividido em 2× por mês (dia 5 e dia 20) criando 2 receitas recorrentes', () => {
    useExpenseStore.setState({
      categories: ['Salário'],
      categoryTypes: { Salário: 'income' },
      banks: [{ id: 'nubank', name: 'Nubank', color: '#8A05BE' }],
      expenses: [],
    })

    render(<TransactionForm />)
    fireEvent.click(screen.getByRole('button', { name: 'Receita' }))

    fireEvent.change(screen.getByLabelText('Valor recebido'), { target: { value: '4000' } })
    fireEvent.change(screen.getByLabelText('Descrição'), { target: { value: 'Salário' } })
    fireEvent.click(screen.getByRole('button', { name: /2× por mês/i }))
    fireEvent.click(screen.getByRole('button', { name: 'Selecionar banco Nubank' }))
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar Receita' }))

    const expenses = useExpenseStore.getState().expenses
    expect(expenses).toHaveLength(2)
    expect(expenses.map((e) => ({ desc: e.description, amount: e.amount, dueDay: e.dueDay, day: e.date.slice(-2), rec: e.isRecurring }))).toEqual([
      { desc: 'Salário (dia 5)', amount: 200000, dueDay: 5, day: '05', rec: true },
      { desc: 'Salário (dia 20)', amount: 200000, dueDay: 20, day: '20', rec: true },
    ])
  })
})

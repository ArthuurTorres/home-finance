// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { useExpenseStore } from '../../store/useExpenseStore'
import { FixedExpensesView } from './FixedExpensesView'
import type { Expense } from '../../utils/finance'

const memberAlice = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Alice',
  color: '#f97316',
  avatar: 'female-1' as const,
}

const sampleFixed: Expense = {
  id: '550e8400-e29b-41d4-a716-446655440777',
  description: 'Internet Fibra',
  date: '2026-11-10',
  amount: 12000,
  dueDay: 10,
  installments: 1,
  paidInstallments: 0,
  isPaid: false,
  isRecurring: true,
  category: 'Moradia',
  cardId: 'cash',
  type: 'expense',
  scope: 'house',
}

beforeEach(() => {
  useExpenseStore.setState({
    activeScope: 'house',
    activeMemberId: undefined,
    banks: [{ id: 'inter', name: 'Inter', color: '#ff7a00' }],
    cards: [{ id: 'nubank', name: 'Nubank', color: '#8A05BE' }],
    members: [memberAlice],
    expenses: [sampleFixed],
  })
})

afterEach(() => {
  cleanup()
})

describe('FixedExpensesView + PayFixedExpenseModal', () => {
  it('mostra "Definir ao pagar" enquanto não paga e registra quem pagou e a forma ao clicar em Pagar', () => {
    render(<FixedExpensesView />)

    expect(screen.getByText('Definir ao pagar')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Pagar' }))

    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(screen.getByText('Quem pagou?')).toBeTruthy()
    expect(screen.getByText('Forma de pagamento')).toBeTruthy()

    // Escolhe Alice e banco Inter no Dinheiro/PIX
    fireEvent.click(screen.getByRole('button', { name: /Alice/i }))
    fireEvent.click(screen.getByRole('button', { name: /Inter/i }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar pagamento' }))

    const updated = useExpenseStore.getState().expenses[0]
    expect(updated.isPaid).toBe(true)
    expect(updated.memberId).toBe(memberAlice.id)
    expect(updated.cardId).toBe('cash')
    expect(updated.bankId).toBe('inter')
    expect(screen.getByText('Dinheiro/PIX · Inter · Alice')).toBeTruthy()
  })

  it('ao clicar em Lançar abre modal perguntando o banco e contabiliza como paga no mês atual', () => {
    render(<FixedExpensesView />)

    fireEvent.click(screen.getByRole('button', { name: 'Lançar' }))

    expect(screen.getByText('De qual conta saiu?')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Inter' }))

    const expenses = useExpenseStore.getState().expenses
    expect(expenses).toHaveLength(2)
    const launched = expenses.find((e) => !e.isRecurring)
    expect(launched).toBeTruthy()
    expect(launched?.isPaid).toBe(true)
    expect(launched?.cardId).toBe('cash')
    expect(launched?.bankId).toBe('inter')
    expect(launched?.paidInstallments).toBe(1)
    expect(screen.getByText('Lançada e paga')).toBeTruthy()
  })
})

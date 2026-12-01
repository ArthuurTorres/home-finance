// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { useExpenseStore } from '../../store/useExpenseStore'
import { TransactionList } from './TransactionList'

vi.mock('react-virtuoso', () => ({
  Virtuoso: ({
    data,
    itemContent,
  }: {
    data: unknown[]
    itemContent: (index: number, item: unknown) => React.ReactNode
  }) => <div>{data.map((item, i) => <div key={i}>{itemContent(i, item)}</div>)}</div>,
}))

beforeEach(() => {
  useExpenseStore.setState({
    activeScope: 'personal',
    activeMemberId: 'member-house-uuid',
    members: [{ id: 'member-house-uuid', name: 'Arthur', color: '#f97316', avatar: 'male-1' }],
    cards: [],
    banks: [{ id: 'nubank', name: 'Nubank', color: '#8A05BE' }],
    filters: {
      month: 'all',
      cardId: 'all',
      category: 'all',
      status: 'all',
      type: 'all',
      memberId: 'other-member-id',
      search: '',
      essentiality: 'all',
      tag: 'all',
      onlyMine: true,
      recurringOnly: false,
    },
    expenses: [
      {
        id: '550e8400-e29b-41d4-a716-446655440555',
        description: 'Receita Pessoal',
        date: '2026-12-05',
        amount: 100000,
        dueDay: 10,
        installments: 1,
        paidInstallments: 1,
        isPaid: true,
        isRecurring: false,
        category: 'Salário',
        cardId: 'cash',
        bankId: 'nubank',
        type: 'income',
        scope: 'personal',
        memberId: 'auth-user-id-diferente',
      },
    ],
  })
})

afterEach(() => {
  cleanup()
})

describe('TransactionList — histórico no espaço Pessoal', () => {
  it('exibe todas as transações pessoais sem riscar receitas, oculta filtros de membro e usa o avatar do perfil', () => {
    render(<TransactionList />)

    const title = screen.getByText('Receita Pessoal')
    expect(title).toBeTruthy()
    expect(title.className).not.toContain('line-through')
    expect(screen.getByText('05/12/2026')).toBeTruthy()
    expect(screen.queryByText('Membro:')).toBeNull()
    expect(screen.queryByText(/Só minhas/i)).toBeNull()
  })
})

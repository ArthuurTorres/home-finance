// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { useExpenseStore } from '../../store/useExpenseStore'
import { getMonthKey } from '../../utils/finance'
import { CardDashboard } from './CardDashboard'

vi.mock('recharts', async () => {
  const actual = await vi.importActual<typeof import('recharts')>('recharts')
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
    LineChart: () => null,
    PieChart: () => null,
  }
})

const monthKey = getMonthKey()

beforeEach(() => {
  useExpenseStore.setState({
    banks: [{ id: 'inter', name: 'Inter', color: '#ff7a00' }],
    cards: [{ id: 'nubank', name: 'Nubank', color: '#8A05BE', limitCents: 500000 }],
    categories: ['Alimentação', 'Lazer'],
    budgets: {},
    expenses: [
      {
        id: '550e8400-e29b-41d4-a716-446655440801',
        description: 'Restaurante',
        date: `${monthKey}-05`,
        amount: 15000,
        dueDay: 10,
        installments: 1,
        paidInstallments: 0,
        isPaid: false,
        isRecurring: false,
        category: 'Alimentação',
        cardId: 'nubank',
        type: 'expense',
      },
      {
        id: '550e8400-e29b-41d4-a716-446655440802',
        description: 'Cinema',
        date: `${monthKey}-08`,
        amount: 8000,
        dueDay: 10,
        installments: 1,
        paidInstallments: 0,
        isPaid: false,
        isRecurring: false,
        category: 'Lazer',
        cardId: 'nubank',
        type: 'expense',
      },
    ],
  })
})

afterEach(() => {
  cleanup()
})

describe('CardDashboard — histórico do cartão, pagar item e pagar fatura', () => {
  it('exibe o histórico de transações do cartão, permite pagar uma conta específica e pagar a fatura inteira', () => {
    render(
      <CardDashboard
        card={{ id: 'nubank', name: 'Nubank', color: '#8A05BE', limitCents: 500000 }}
        onBack={() => {}}
      />
    )

    expect(screen.getByText('Fatura e Histórico do Cartão')).toBeTruthy()
    expect(screen.getByText('Restaurante')).toBeTruthy()
    expect(screen.getByText('Cinema')).toBeTruthy()

    // Paga conta específica ("Restaurante") via Inter
    fireEvent.click(screen.getByRole('button', { name: 'Pagar Restaurante' }))
    expect(screen.getByText('De qual conta saiu?')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Inter' }))

    const afterSingle = useExpenseStore.getState().expenses
    expect(afterSingle.find((e) => e.description === 'Restaurante')?.isPaid).toBe(true)
    expect(afterSingle.find((e) => e.description === 'Cinema')?.isPaid).toBe(false)

    // Paga o restante da fatura ("Cinema")
    fireEvent.click(screen.getByRole('button', { name: /Pagar fatura/i }))
    fireEvent.click(screen.getByRole('button', { name: 'Inter' }))

    const afterInvoice = useExpenseStore.getState().expenses
    expect(afterInvoice.every((e) => e.isPaid)).toBe(true)
    expect(screen.getByText('Fatura paga')).toBeTruthy()
  })

  it('mostra gastos por categoria no cartão e permite registrar abatimento antecipado de R$ 100', () => {
    render(
      <CardDashboard
        card={{ id: 'nubank', name: 'Nubank', color: '#8A05BE', limitCents: 500000 }}
        onBack={() => {}}
      />
    )

    // Gastos por categoria exibem Alimentação (R$ 150) e Lazer (R$ 80)
    expect(screen.getByText('Gastos por Categoria neste Cartão')).toBeTruthy()
    expect(screen.getByText('Alimentação')).toBeTruthy()
    expect(screen.getByText('Lazer')).toBeTruthy()

    // Registra abatimento antecipado de R$ 100,00 (fatura era R$ 230 -> resta R$ 130)
    fireEvent.click(screen.getByRole('button', { name: 'Abater valor' }))
    fireEvent.change(screen.getByLabelText(/Quanto você quer abater/i), { target: { value: '100' } })
    fireEvent.click(screen.getByRole('button', { name: 'Registrar abatimento' }))

    expect(screen.getByText('Abatimentos antecipados')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Pagar fatura \(R\$\s*130,00\)/i })).toBeTruthy()
  })
})

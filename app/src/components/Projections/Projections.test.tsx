// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { useExpenseStore } from '../../store/useExpenseStore'
import { Projections } from './Projections'

let capturedChartData: Array<{ name: string; value: number; income: number; balance: number }> = []

vi.mock('recharts', async () => {
  const actual = await vi.importActual<typeof import('recharts')>('recharts')
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
    BarChart: ({
      data,
      children,
    }: {
      data: Array<{ name: string; value: number; income: number; balance: number }>
      children: React.ReactNode
    }) => {
      capturedChartData = data
      return <div data-testid="bar-chart">{children}</div>
    },
    Bar: () => null,
    XAxis: () => null,
    YAxis: () => null,
    CartesianGrid: () => null,
    Tooltip: () => null,
    Cell: () => null,
  }
})

beforeEach(() => {
  capturedChartData = []
})

afterEach(() => {
  cleanup()
})

describe('Projections — auditoria de números nos 6 meses', () => {
  it('calcula exatamente R$ 1.500 (sem dobrar para 3k) e balance em reais no chartData', () => {
    const now = new Date()
    const yyyyMm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`

    useExpenseStore.setState({
      expenses: [
        {
          id: '550e8400-e29b-41d4-a716-446655440901',
          description: 'Aluguel',
          date: `${yyyyMm}-05`,
          amount: 150000, // R$ 1.500,00
          dueDay: 10,
          installments: 1,
          paidInstallments: 0,
          isPaid: false,
          isRecurring: true,
          category: 'Moradia',
          cardId: 'cash',
          type: 'expense',
        },
        {
          id: '550e8400-e29b-41d4-a716-446655440902',
          description: 'Salário',
          date: `${yyyyMm}-01`,
          amount: 360000, // R$ 3.600,00
          dueDay: 5,
          installments: 1,
          paidInstallments: 0,
          isPaid: false,
          isRecurring: true,
          category: 'Outros',
          cardId: 'cash',
          type: 'income',
        },
      ],
    })

    render(<Projections />)

    expect(capturedChartData).toHaveLength(6)
    for (const row of capturedChartData) {
      expect(row.value).toBe(1500)
      expect(row.income).toBe(3600)
      // Antes passava centavos (210000) em vez de reais (2100), exibindo "210 mil" no tooltip
      expect(row.balance).toBe(2100)
    }

    // Cards superiores também devem bater exatamente com R$ 1.500,00
    expect(screen.getAllByText(/1\.500,00/).length).toBeGreaterThanOrEqual(2)
  })
})

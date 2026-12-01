import type { StateCreator } from 'zustand'
import type { BudgetMap, Category } from '../utils/finance'
import { getCategorySpending, getEffectiveMonthBudgets, getMonthlySummary, makeMonthBudgetKey } from '../utils/finance'
import type { MonthlySummary } from '../utils/finance'
import type { ExpenseState } from './useExpenseStore'

export interface BudgetSlice {
  budgets: BudgetMap
  setBudget: (category: Category, limit: number) => void
  setBudgetForMonth: (month: string, category: Category, limit: number) => void
  copyBudgetsFromMonth: (fromMonth: string, toMonth: string) => number
  getCategorySpending: (month: string) => ReturnType<typeof getCategorySpending>
  getMonthlySummary: (month: string) => MonthlySummary
}

export const createBudgetSlice: StateCreator<ExpenseState, [], [], BudgetSlice> = (set, get) => ({
  budgets: {} as BudgetMap,

  setBudget: (category, limit) =>
    set((state) => ({ budgets: { ...state.budgets, [category]: limit } })),

  setBudgetForMonth: (month, category, limit) =>
    set((state) => ({
      budgets: {
        ...state.budgets,
        [makeMonthBudgetKey(month, category)]: limit,
      },
    })),

  copyBudgetsFromMonth: (fromMonth, toMonth) => {
    const source = getEffectiveMonthBudgets(get().budgets, fromMonth)
    const entries = Object.entries(source).filter(([, limit]) => limit > 0)
    if (entries.length === 0) return 0
    set((state) => {
      const next = { ...state.budgets }
      for (const [category, limit] of entries) {
        next[makeMonthBudgetKey(toMonth, category)] = limit
      }
      return { budgets: next }
    })
    get().addToast(`Orçamentos copiados para ${toMonth}!`, 'success')
    return entries.length
  },

  getCategorySpending: (month) => getCategorySpending(get().expenses, month, get().budgets),

  getMonthlySummary: (month) => getMonthlySummary(get().expenses, month),
})
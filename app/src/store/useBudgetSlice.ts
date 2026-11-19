import type { StateCreator } from 'zustand'
import type { BudgetMap, Category } from '../utils/finance'
import { getCategorySpending } from '../utils/finance'
import type { MonthlySummary } from '../utils/finance'
import { getMonthlySummary } from '../utils/finance'
import type { ExpenseState } from './useExpenseStore'

export interface BudgetSlice {
  budgets: BudgetMap
  setBudget: (category: Category, limit: number) => void
  getCategorySpending: (month: string) => ReturnType<typeof getCategorySpending>
  getMonthlySummary: (month: string) => MonthlySummary
}

export const createBudgetSlice: StateCreator<ExpenseState, [], [], BudgetSlice> = (set, get) => ({
  budgets: {} as BudgetMap,

  setBudget: (category, limit) =>
    set((state) => ({ budgets: { ...state.budgets, [category]: limit } })),

  getCategorySpending: (month) => getCategorySpending(get().expenses, month, get().budgets),

  getMonthlySummary: (month) => getMonthlySummary(get().expenses, month),
})
import type { StateCreator } from 'zustand'
import { v4 as uuidv4 } from 'uuid'
import type { Expense } from '../utils/finance'
import type { ExpenseState } from './useExpenseStore'

export interface ExpenseSlice {
  expenses: Expense[]
  addExpense: (expense: Omit<Expense, 'id'>) => void
  addExpenses: (expenses: Omit<Expense, 'id'>[]) => number
  updateExpense: (id: string, data: Partial<Expense>) => void
  removeExpense: (id: string) => void
  togglePaid: (id: string) => void
}

export const createExpenseSlice: StateCreator<ExpenseState, [], [], ExpenseSlice> = (set, get) => ({
  expenses: [],

  addExpense: (data) => {
    const newExpense: Expense = { ...data, id: uuidv4() }
    set((state) => ({ expenses: [newExpense, ...state.expenses] }))
    get().addToast('Despesa adicionada com sucesso!', 'success')
  },

  addExpenses: (data) => {
    if (data.length === 0) return 0
    const created = data.map((item) => ({ ...item, id: uuidv4() }))
    set((state) => ({ expenses: [...created, ...state.expenses] }))
    get().addToast(
      `${created.length} transaç${created.length === 1 ? 'ão' : 'ões'} importada${created.length === 1 ? '' : 's'}!`,
      'success'
    )
    return created.length
  },

  updateExpense: (id, data) => {
    set((state) => ({
      expenses: state.expenses.map((e) =>
        e.id === id ? { ...e, ...data } : e
      ),
    }))
    get().setEditingId(null)
    get().addToast('Despesa atualizada!', 'success')
  },

  removeExpense: (id) => {
    set((state) => ({
      expenses: state.expenses.filter((e) => e.id !== id),
    }))
    get().addToast('Despesa removida.', 'info')
  },

  togglePaid: (id) => {
    set((state) => ({
      expenses: state.expenses.map((e) =>
        e.id === id ? { ...e, isPaid: !e.isPaid } : e
      ),
    }))
  },
})
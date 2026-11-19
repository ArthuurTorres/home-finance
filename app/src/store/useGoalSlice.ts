import type { StateCreator } from 'zustand'
import { v4 as uuidv4 } from 'uuid'
import type { SavingsGoal } from '../utils/finance'
import type { ExpenseState } from './useExpenseStore'

export interface GoalSlice {
  goals: SavingsGoal[]
  addGoal: (goal: Omit<SavingsGoal, 'id'>) => void
  updateGoal: (id: string, data: Partial<SavingsGoal>) => void
  removeGoal: (id: string) => void
  contributeToGoal: (id: string, amount: number) => void
}

export const createGoalSlice: StateCreator<ExpenseState, [], [], GoalSlice> = (set, get) => ({
  goals: [],

  addGoal: (data) => {
    const newGoal: SavingsGoal = { ...data, id: uuidv4() }
    set((state) => ({ goals: [...state.goals, newGoal] }))
    get().addToast('Meta criada!', 'success')
  },

  updateGoal: (id, data) =>
    set((state) => ({
      goals: state.goals.map((g) => (g.id === id ? { ...g, ...data } : g)),
    })),

  removeGoal: (id) => {
    set((state) => ({ goals: state.goals.filter((g) => g.id !== id) }))
    get().addToast('Meta removida.', 'info')
  },

  contributeToGoal: (id, amount) => {
    set((state) => ({
      goals: state.goals.map((g) =>
        g.id === id ? { ...g, currentAmount: Math.min(g.targetAmount, g.currentAmount + amount) } : g
      ),
    }))
    get().addToast('Contribuição registrada!', 'success')
  },
})
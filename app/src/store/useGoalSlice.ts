import type { StateCreator } from 'zustand'
import { v4 as uuidv4 } from 'uuid'
import type { SavingsGoal } from '../utils/finance'
import type { ExpenseState } from './useExpenseStore'

export interface GoalOperation {
  id: string
  goalId: string
  goalName: string
  month: string // YYYY-MM
  amount: number // centavos
  date: string // ISO
  note?: string
}

export interface GoalSlice {
  goals: SavingsGoal[]
  goalOperations: GoalOperation[]
  addGoal: (goal: Omit<SavingsGoal, 'id'>) => void
  updateGoal: (id: string, data: Partial<SavingsGoal>) => void
  removeGoal: (id: string) => void
  contributeToGoal: (id: string, amount: number, options?: { month?: string; note?: string }) => void
}

export const createGoalSlice: StateCreator<ExpenseState, [], [], GoalSlice> = (set, get) => ({
  goals: [],
  goalOperations: [],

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
    set((state) => ({
      goals: state.goals.filter((g) => g.id !== id),
      goalOperations: state.goalOperations.filter((op) => op.goalId !== id),
    }))
    get().addToast('Meta removida.', 'info')
  },

  contributeToGoal: (id, amount, options) => {
    const goal = get().goals.find((g) => g.id === id)
    if (!goal || amount <= 0) return
    const now = new Date()
    const opMonth = options?.month || now.toISOString().slice(0, 7)
    const op: GoalOperation = {
      id: uuidv4(),
      goalId: id,
      goalName: goal.name,
      month: opMonth,
      amount,
      date: now.toISOString(),
      note: options?.note?.trim() || undefined,
    }
    set((state) => ({
      goals: state.goals.map((g) =>
        g.id === id ? { ...g, currentAmount: Math.min(g.targetAmount, g.currentAmount + amount) } : g
      ),
      goalOperations: [op, ...state.goalOperations],
    }))
    get().addToast('Contribuição registrada!', 'success')
  },
})
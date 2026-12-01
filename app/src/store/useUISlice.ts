import type { StateCreator } from 'zustand'
import { v4 as uuidv4 } from 'uuid'
import type { ExpenseState, Toast } from './useExpenseStore'
import type { Scope } from '../utils/finance'
import { DEFAULT_DASHBOARD_ORDER, mergeDashboardOrder, exportToJSON, importFromJSON } from '../utils/finance'
import type { BudgetMap } from '../utils/finance'

export interface UISlice {
  householdId: string | null
  activeScope: Scope
  editingId: string | null
  toasts: Toast[]
  dashboardOrder: string[]
  setHouseholdId: (id: string | null) => void
  setActiveScope: (scope: Scope) => void
  setEditingId: (id: string | null) => void
  addToast: (message: string, type?: Toast['type']) => void
  removeToast: (id: string) => void
  setDashboardOrder: (order: string[]) => void
  resetForHousehold: () => void
  exportData: () => string
  importData: (json: string) => number
}

const DEFAULT_FILTERS = {
  cardId: 'all' as const,
  category: 'all' as const,
  status: 'all' as const,
  search: '',
  month: 'all',
  recurringOnly: false,
  memberId: 'all',
  type: 'all' as const,
  essentiality: 'all' as const,
  tag: 'all',
  onlyMine: false,
}

export const createUISlice: StateCreator<ExpenseState, [], [], UISlice> = (set, get) => ({
  householdId: null,
  activeScope: 'house' as Scope,
  editingId: null,
  toasts: [],
  dashboardOrder: DEFAULT_DASHBOARD_ORDER,

  setHouseholdId: (id) => set({ householdId: id }),

  setActiveScope: (scope) =>
    set({
      activeScope: scope,
      expenses: [],
      banks: [],
      members: [],
      goals: [],
      budgets: {} as BudgetMap,
      categories: [],
      cards: [],
      categoryIcons: {},
      categoryTypes: {},
      activeMemberId: null,
      filters: DEFAULT_FILTERS,
      editingId: null,
    }),

  setEditingId: (id) => set({ editingId: id }),

  addToast: (message, type = 'info') => {
    const id = uuidv4()
    set((state) => ({ toasts: [...state.toasts, { id, message, type }] }))
    setTimeout(() => get().removeToast(id), 3000)
  },

  removeToast: (id) =>
    set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),

  setDashboardOrder: (order) =>
    set({ dashboardOrder: mergeDashboardOrder(order, DEFAULT_DASHBOARD_ORDER as string[]) }),

  resetForHousehold: () =>
    set({
      expenses: [],
      banks: [],
      members: [],
      goals: [],
      budgets: {} as BudgetMap,
      categories: [],
      cards: [],
      categoryIcons: {},
      categoryTypes: {},
      activeMemberId: null,
      dashboardOrder: [...DEFAULT_DASHBOARD_ORDER],
      filters: DEFAULT_FILTERS,
      editingId: null,
    }),

  exportData: () => exportToJSON(get().expenses),

  importData: (json) => {
    const imported = importFromJSON(json)
    if (imported.length > 0) {
      set({ expenses: imported })
      get().addToast(`${imported.length} despesas importadas!`, 'success')
    } else {
      get().addToast('Nenhuma despesa válida encontrada no arquivo.', 'error')
    }
    return imported.length
  },
})

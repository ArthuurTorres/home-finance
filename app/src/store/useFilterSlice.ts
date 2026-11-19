import type { StateCreator } from 'zustand'
import type { ExpenseState, Filters } from './useExpenseStore'

const DEFAULT_FILTERS: Filters = {
  cardId: 'all',
  category: 'all',
  status: 'all',
  search: '',
  month: 'all',
  recurringOnly: false,
  memberId: 'all',
  type: 'all',
  essentiality: 'all',
  tag: 'all',
  onlyMine: false,
}

export interface FilterSlice {
  filters: Filters
  setFilter: <K extends keyof Filters>(key: K, value: Filters[K]) => void
  clearFilters: () => void
}

export const createFilterSlice: StateCreator<ExpenseState, [], [], FilterSlice> = (set) => ({
  filters: DEFAULT_FILTERS,

  setFilter: (key, value) =>
    set((state) => ({ filters: { ...state.filters, [key]: value } })),

  clearFilters: () => set({ filters: DEFAULT_FILTERS }),
})
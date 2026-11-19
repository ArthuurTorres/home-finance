import type { StateCreator } from 'zustand'
import type { ExpenseState } from './useExpenseStore'
import { DEFAULT_CATEGORIES } from '../utils/finance'
import type { BudgetMap } from '../utils/finance'

export interface CategorySlice {
  categories: string[]
  categoryIcons: Record<string, string>
  addCategory: (name: string) => void
  removeCategory: (name: string, redirectTo?: string) => void
  renameCategory: (oldName: string, newName: string) => void
  setCategoryIcon: (category: string, iconKey: string) => void
  reorderCategories: (fromIndex: number, toIndex: number) => void
}

export const createCategorySlice: StateCreator<ExpenseState, [], [], CategorySlice> = (set, get) => ({
  categories: [...DEFAULT_CATEGORIES],
  categoryIcons: {},

  addCategory: (name) => {
    const trimmed = name.trim()
    if (!trimmed) return
    const exists = get().categories.some((c) => c.toLowerCase() === trimmed.toLowerCase())
    if (exists) {
      get().addToast('Essa categoria já existe.', 'error')
      return
    }
    set((s) => ({ categories: [...s.categories, trimmed] }))
    get().addToast(`Categoria "${trimmed}" criada!`, 'success')
  },

  removeCategory: (name, redirectTo) => {
    const inUse = get().expenses.some((e) => e.category === name)
    if (inUse && !redirectTo) {
      get().addToast('Escolha uma categoria de destino para mover as despesas.', 'error')
      return
    }
    if (redirectTo === name) return
    set((s) => ({
      categories: s.categories.filter((c) => c !== name),
      expenses: redirectTo
        ? s.expenses.map((e) => (e.category === name ? { ...e, category: redirectTo } : e))
        : s.expenses,
      budgets: Object.fromEntries(Object.entries(s.budgets).filter(([k]) => k !== name)) as BudgetMap,
    }))
    get().addToast(
      redirectTo
        ? `Categoria "${name}" removida e lançamentos movidos para "${redirectTo}".`
        : `Categoria "${name}" removida.`,
      'info'
    )
  },

  renameCategory: (oldName, newName) => {
    const trimmed = newName.trim()
    if (!trimmed || trimmed === oldName) return
    const exists = get().categories.some((c) => c.toLowerCase() === trimmed.toLowerCase())
    if (exists) {
      get().addToast('Já existe uma categoria com esse nome.', 'error')
      return
    }
    set((s) => ({
      categories: s.categories.map((c) => (c === oldName ? trimmed : c)),
      expenses: s.expenses.map((e) => (e.category === oldName ? { ...e, category: trimmed } : e)),
      budgets: Object.fromEntries(
        Object.entries(s.budgets).map(([k, v]) => (k === oldName ? [trimmed, v] : [k, v]))
      ) as BudgetMap,
      categoryIcons: s.categoryIcons?.[oldName]
        ? Object.fromEntries(
            Object.entries(s.categoryIcons).map(([k, v]) => (k === oldName ? [trimmed, v] : [k, v]))
          )
        : s.categoryIcons,
    }))
    get().addToast(`Categoria renomeada para "${trimmed}".`, 'success')
  },

  setCategoryIcon: (category, iconKey) => {
    set((s) => ({ categoryIcons: { ...s.categoryIcons, [category]: iconKey } }))
  },

  reorderCategories: (fromIndex, toIndex) => {
    set((s) => {
      if (fromIndex === toIndex) return {}
      if (fromIndex < 0 || toIndex < 0 || fromIndex >= s.categories.length || toIndex >= s.categories.length) return {}
      const next = [...s.categories]
      const [moved] = next.splice(fromIndex, 1)
      next.splice(toIndex, 0, moved)
      return { categories: next }
    })
  },
})
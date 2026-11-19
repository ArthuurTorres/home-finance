import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import type { CardId, Category, Scope } from '../utils/finance'
import { DEFAULT_CATEGORIES, DEFAULT_CARDS, DEFAULT_BANKS, DEFAULT_DASHBOARD_ORDER, validateExpenses, mergeDashboardOrder } from '../utils/finance'
import type { BudgetMap } from '../utils/finance'

// --- Slice Creators ---
import { createExpenseSlice, type ExpenseSlice } from './useExpenseSlice'
import { createCardSlice, type CardSlice } from './useCardSlice'
import { createBankSlice, type BankSlice } from './useBankSlice'
import { createMemberSlice, type MemberSlice } from './useMemberSlice'
import { createBudgetSlice, type BudgetSlice } from './useBudgetSlice'
import { createGoalSlice, type GoalSlice } from './useGoalSlice'
import { createCategorySlice, type CategorySlice } from './useCategorySlice'
import { createFilterSlice, type FilterSlice } from './useFilterSlice'
import { createUISlice, type UISlice } from './useUISlice'

// --- Tipos de Filtro e UI (re-exportados para compatibilidade) ---

export interface Filters {
  cardId: CardId | 'all'
  category: Category | 'all'
  status: 'all' | 'paid' | 'pending'
  search: string
  month: string // formato YYYY-MM ou 'all'
  recurringOnly: boolean
  memberId: string | 'all'
  type: 'all' | 'income' | 'expense'
  essentiality: 'all' | 'essential' | 'necessary' | 'extra'
  tag: string | 'all'
  onlyMine: boolean
}

export interface Toast {
  id: string
  message: string
  type: 'success' | 'error' | 'info'
}

// --- Combined State Type ---

export type ExpenseState = ExpenseSlice &
  CardSlice &
  BankSlice &
  MemberSlice &
  BudgetSlice &
  GoalSlice &
  CategorySlice &
  FilterSlice &
  UISlice

// --- Store ---

export const useExpenseStore = create<ExpenseState>()(
  persist(
    (...a) => ({
      ...createExpenseSlice(...a),
      ...createCardSlice(...a),
      ...createBankSlice(...a),
      ...createMemberSlice(...a),
      ...createBudgetSlice(...a),
      ...createGoalSlice(...a),
      ...createCategorySlice(...a),
      ...createFilterSlice(...a),
      ...createUISlice(...a),
    }),
    {
      name: 'casa-em-ordem-v2',
      storage: createJSONStorage(() => localStorage),
      // Validação ao carregar do storage (Melhoria #4)
      onRehydrateStorage: () => (state) => {
        if (state?.expenses) {
          state.expenses = validateExpenses(state.expenses)
        }
        if (state) {
          const merged = mergeDashboardOrder(state.dashboardOrder, DEFAULT_DASHBOARD_ORDER as string[])
          if (JSON.stringify(merged) !== JSON.stringify(state.dashboardOrder)) {
            state.dashboardOrder = merged
          }
        }
      },
      // Persistir apenas dados, não funções nem UI efêmera
      partialize: (state) => ({
        householdId: state.householdId,
        activeScope: state.activeScope,
        expenses: state.expenses,
        filters: state.filters,
        budgets: state.budgets,
        goals: state.goals,
        categories: state.categories,
        cards: state.cards,
        banks: state.banks,
        members: state.members,
        activeMemberId: state.activeMemberId,
        dashboardOrder: state.dashboardOrder,
        categoryIcons: state.categoryIcons,
      }),
    }
  )
)
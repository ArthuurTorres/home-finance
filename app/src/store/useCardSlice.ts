import type { StateCreator } from 'zustand'
import { v4 as uuidv4 } from 'uuid'
import type { CreditCardDef } from '../utils/finance'
import type { ExpenseState } from './useExpenseStore'

export interface CardSlice {
  cards: CreditCardDef[]
  addCard: (card: Omit<CreditCardDef, 'id'>) => void
  removeCard: (id: string, redirectToId?: string) => void
  updateCard: (id: string, data: Partial<Omit<CreditCardDef, 'id'>>) => void
}

export const createCardSlice: StateCreator<ExpenseState, [], [], CardSlice> = (set, get) => ({
  cards: [],

  addCard: (data) => {
    const newCard: CreditCardDef = { ...data, id: uuidv4() }
    set((s) => ({ cards: [...s.cards, newCard] }))
    get().addToast(`Cartão "${newCard.name}" criado!`, 'success')
  },

  removeCard: (id, redirectToId) => {
    const inUse = get().expenses.some((e) => e.cardId === id)
    if (inUse && !redirectToId) {
      get().addToast('Escolha um cartão de destino para mover as despesas.', 'error')
      return
    }
    if (redirectToId === id) return
    set((s) => ({
      cards: s.cards.filter((c) => c.id !== id),
      filters: s.filters.cardId === id ? { ...s.filters, cardId: 'all' } : s.filters,
      expenses: redirectToId
        ? s.expenses.map((e) => (e.cardId === id ? { ...e, cardId: redirectToId } : e))
        : s.expenses,
    }))
    get().addToast(
      redirectToId ? 'Cartão removido e despesas transferidas.' : 'Cartão removido.',
      'info'
    )
  },

  updateCard: (id, data) => {
    set((s) => ({
      cards: s.cards.map((c) => (c.id === id ? { ...c, ...data } : c)),
    }))
    get().addToast('Cartão atualizado!', 'success')
  },
})
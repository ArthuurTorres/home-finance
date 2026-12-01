import type { StateCreator } from 'zustand'
import { v4 as uuidv4 } from 'uuid'
import type { Bank } from '../utils/finance'
import type { ExpenseState } from './useExpenseStore'

export interface BankSlice {
  banks: Bank[]
  addBank: (bank: Omit<Bank, 'id'>) => Bank
  removeBank: (id: string, redirectToId?: string) => void
  updateBank: (id: string, data: Partial<Omit<Bank, 'id'>>) => void
}

export const createBankSlice: StateCreator<ExpenseState, [], [], BankSlice> = (set, get) => ({
  banks: [],

  addBank: (data) => {
    const newBank: Bank = { ...data, id: uuidv4() }
    set((s) => ({ banks: [...s.banks, newBank] }))
    get().addToast(`Banco "${newBank.name}" criado!`, 'success')
    return newBank
  },

  removeBank: (id, redirectToId) => {
    const inUse = get().expenses.some((e) => e.bankId === id)
    if (inUse && !redirectToId) {
      get().addToast('Escolha um banco de destino para mover os lançamentos.', 'error')
      return
    }
    if (redirectToId === id) return
    set((s) => ({
      banks: s.banks.filter((b) => b.id !== id),
      // Desvincula ou redireciona cartões que apontavam para o banco removido
      cards: s.cards.map((c) =>
        c.bankId === id ? { ...c, bankId: redirectToId || undefined } : c
      ),
      expenses: redirectToId
        ? s.expenses.map((e) => (e.bankId === id ? { ...e, bankId: redirectToId } : e))
        : s.expenses,
    }))
    get().addToast(
      redirectToId ? 'Banco removido e lançamentos transferidos.' : 'Banco removido.',
      'info'
    )
  },

  updateBank: (id, data) => {
    set((s) => ({
      banks: s.banks.map((b) => (b.id === id ? { ...b, ...data } : b)),
    }))
    get().addToast('Banco atualizado!', 'success')
  },
})
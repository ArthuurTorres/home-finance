import type { StateCreator } from 'zustand'
import type { Member } from '../utils/finance'
import type { ExpenseState } from './useExpenseStore'

export interface MemberSlice {
  members: Member[]
  activeMemberId: string | null
  updateMember: (id: string, data: Partial<Member>) => void
  removeMember: (id: string, redirectToId?: string) => void
  setActiveMember: (id: string | null) => void
  addMember: (member: Member) => void
}

export const createMemberSlice: StateCreator<ExpenseState, [], [], MemberSlice> = (set, get) => ({
  members: [],
  activeMemberId: null,

  updateMember: (id, data) => {
    set((s) => ({
      members: s.members.map((m) => (m.id === id ? { ...m, ...data } : m)),
    }))
  },

  removeMember: (id, redirectToId) => {
    const member = get().members.find((m) => m.id === id)
    const hasTransactions = get().expenses.some((e) => e.memberId === id)
    if (hasTransactions && !redirectToId) {
      get().addToast(`Escolha um membro de destino para as transações de "${member?.name}".`, 'error')
      return
    }
    if (redirectToId === id) return
    set((s) => ({
      members: s.members.filter((m) => m.id !== id),
      activeMemberId: s.activeMemberId === id ? null : s.activeMemberId,
      expenses: redirectToId
        ? s.expenses.map((e) => (e.memberId === id ? { ...e, memberId: redirectToId } : e))
        : s.expenses,
    }))
    get().addToast(
      redirectToId
        ? `Membro "${member?.name}" removido e transações transferidas.`
        : `Membro "${member?.name}" removido.`,
      'info'
    )
  },

  setActiveMember: (id) => set({ activeMemberId: id }),

  addMember: (member) =>
    set((s) => ({
      members: [...s.members, member],
    })),
})
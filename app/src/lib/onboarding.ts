import { supabase } from './supabase'
import { getMyProfile } from './profile'
import { useExpenseStore } from '../store/useExpenseStore'
import type { Member } from '../utils/finance'

/**
 * O tour de boas-vindas só aparece para quem nunca o viu (onboarded_at nulo).
 * A conta antiga já foi marcada no banco, então isso vale apenas para cadastros novos.
 */
export async function isOnboardingPending(): Promise<boolean> {
  const profile = await getMyProfile()
  if (!profile) return false
  return !profile.onboarded_at
}

/** Marca o tour como visto (concluído ou pulado). */
export async function finishOnboarding(): Promise<void> {
  const { error } = await supabase.rpc('finish_onboarding')
  if (error) throw error
}

/** After finishing onboarding, auto-add the user as a member of their current household.
 *  This runs after finishOnboarding() succeeds and ensures the user appears
 *  in the "Quem pagou?" / Member Balance screens immediately. */
export async function autoAddMemberOnHousehold(householdId?: string): Promise<void> {
  try {
    // Get the user's profile / current household
    const profile = await (supabase as any).rpc('ensure_profile', {
      p_display_name: undefined,
    }).catch(() => ({ error: null }))

    const { data: { user } } = await (supabase as any).auth.getUser()
    if (!user) return // not logged in — don't block

    // Use provided householdId or try to fetch the current household the user is in
    let finalHouseholdId = householdId
    if (!finalHouseholdId) {
      try {
        const { data: links, error: linkError } = await (supabase as any)
          .from('household_members')
          .select('household_id')
          .limit(1)

        if (!linkError && links?.[0]?.household_id) {
          finalHouseholdId = links[0].household_id
        }
      } catch {
        // ignored — if we can't fetch household, just skip
      }
    }

    // Add the member to the Zustand store if we have a household
    if (finalHouseholdId) {
      const member: import('../utils/finance').Member = {
        id: user.id,
        name: user.user_metadata?.display_name || user.email?.split('@')[0] || 'Membro',
        color: '#f97316', // terracota padrão
        avatar: null,
      }
      // Use the member slice from the expense store
      ;(useExpenseStore as any).getState().addMember(member)
    }
  } catch {
    // Silently fail — não pode bloquear o onboarding se isso falhar
  }
}

/**
 * Limpa o Zustand store e as tabelas Supabase na primeira entrada.
 * Chamada quando onboarded_at === null, ANTES de gravar o onboarded_at.
 *
 * a) Zera o store local (expenses, cards, banks, members, budgets, goals,
 *    categories, activeMemberId, dashboardOrder, filters, editingId).
 * b) Tenta RPC reset_user_data; se falhar, faz delete manual em cada tabela.
 * c) Não apaga estrutura (RLS, políticas, schemas) — só dados do usuário.
 */
export async function resetDatabaseOnFirstEntry(): Promise<void> {
  // a) Limpa o Zustand store — resetForHousehold já zera todos os slices
  useExpenseStore.getState().resetForHousehold()

  // b) Limpa as tabelas no Supabase
  try {
    const { error: rpcError } = await (supabase as any).rpc('reset_user_data')
    if (rpcError) {
      // Fallback: delete manual em cada tabela (apenas dados do usuário logado)
      const { data: { user } } = await supabase.auth.getUser()
      if (user) {
        await (supabase as any).from('expenses').delete().eq('user_id', user.id)
        await (supabase as any).from('cards').delete().eq('user_id', user.id)
        await (supabase as any).from('banks').delete().eq('user_id', user.id)
        await (supabase as any).from('members').delete().eq('user_id', user.id)
        await (supabase as any).from('budgets').delete().eq('user_id', user.id)
        await (supabase as any).from('goals').delete().eq('user_id', user.id)
        await (supabase as any).from('categories').delete().eq('user_id', user.id)
      }
    }
  } catch {
    // Fallback silencioso — o store já foi limpo, o sync vai repopular vazio
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (user) {
        await (supabase as any).from('expenses').delete().eq('user_id', user.id)
        await (supabase as any).from('cards').delete().eq('user_id', user.id)
        await (supabase as any).from('banks').delete().eq('user_id', user.id)
        await (supabase as any).from('members').delete().eq('user_id', user.id)
        await (supabase as any).from('budgets').delete().eq('user_id', user.id)
        await (supabase as any).from('goals').delete().eq('user_id', user.id)
        await (supabase as any).from('categories').delete().eq('user_id', user.id)
      }
    } catch {
      // Último recurso: não bloqueia o onboarding
    }
  }
}
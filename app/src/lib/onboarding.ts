import { supabase } from './supabase'
import { getMyProfile } from './profile'
import { useExpenseStore } from '../store/useExpenseStore'
import type { Member, MemberAvatar } from '../utils/finance'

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

/**
 * Sincroniza nome, cor e avatar do usuário logado com o seu rótulo em `public.members`
 * e no Zustand (`members` + `activeMemberId`), evitando o nome do e-mail e evitando duplicatas
 * entre a linha criada pelo trigger no Supabase (`id` aleatório + `user_id`) e a store local.
 */
export async function syncMyMemberProfile(
  householdId?: string,
  override?: { name?: string; color?: string; avatar?: MemberAvatar }
): Promise<void> {
  try {
    const profile = await getMyProfile().catch(() => null)
    const { data: { user } } = await (supabase as any).auth.getUser()
    if (!user) return

    let finalHouseholdId = householdId || useExpenseStore.getState().householdId || undefined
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
        // ignored
      }
    }

    if (!finalHouseholdId) return

    const resolvedName =
      override?.name?.trim() ||
      profile?.display_name?.trim() ||
      (user.user_metadata?.display_name as string | undefined)?.trim() ||
      user.email?.split('@')[0] ||
      'Membro'

    const resolvedColor = override?.color || profile?.color || '#f97316'
    const resolvedAvatar: MemberAvatar =
      override?.avatar !== undefined
        ? override.avatar
        : ((profile?.avatar as MemberAvatar | null) ?? null)

    // Procura primeiro no Supabase qual linha em `public.members` pertence a este `user_id` nesta casa
    // (o trigger `ensure_member_label` cria com `id = gen_random_uuid()`, diferente de `user.id`).
    let serverMemberId: string | undefined
    try {
      const { data: serverRows } = await supabase
        .from('members')
        .select('id, user_id')
        .eq('household_id', finalHouseholdId)
        .eq('user_id', user.id)

      if (serverRows && serverRows.length > 0) {
        // Prioriza uma linha que não seja a duplicata legada `id === user.id`, se houver mais de uma
        const primary = serverRows.find((r) => r.id !== user.id) ?? serverRows[0]
        serverMemberId = primary.id

        await supabase
          .from('members')
          .update({
            name: resolvedName,
            color: resolvedColor,
            avatar: resolvedAvatar,
          })
          .eq('id', serverMemberId)

        // Remove eventuais linhas duplicadas antigas do mesmo user_id
        const extras = serverRows.filter((r) => r.id !== serverMemberId).map((r) => r.id)
        if (extras.length > 0) {
          await supabase.from('members').delete().in('id', extras)
        }
      }
    } catch {
      // Offline / mock fallback: segue atualizando o store local normalmente
    }

    const store = useExpenseStore.getState()
    const emailPrefix = user.email?.split('@')[0]?.toLowerCase()
    const matchingLocal = store.members.filter(
      (m) =>
        m.id === serverMemberId ||
        m.userId === user.id ||
        m.id === user.id ||
        (emailPrefix && m.name.trim().toLowerCase() === emailPrefix)
    )

    const targetId =
      serverMemberId ??
      matchingLocal.find((m) => m.id !== user.id)?.id ??
      matchingLocal[0]?.id ??
      user.id

    // Reaponta despesas de duplicatas locais para o id canônico antes de limpar duplicatas
    const duplicateIds = matchingLocal.filter((m) => m.id !== targetId).map((m) => m.id)
    if (duplicateIds.length > 0) {
      const dupSet = new Set(duplicateIds)
      useExpenseStore.setState((s) => ({
        expenses: s.expenses.map((e) =>
          e.memberId && dupSet.has(e.memberId) ? { ...e, memberId: targetId } : e
        ),
        members: s.members.filter((m) => !dupSet.has(m.id)),
      }))
    }

    const existsInStore = useExpenseStore.getState().members.some((m) => m.id === targetId)
    if (existsInStore) {
      useExpenseStore.getState().updateMember(targetId, {
        name: resolvedName,
        color: resolvedColor,
        avatar: resolvedAvatar,
        userId: user.id,
      })
    } else {
      const member: Member = {
        id: targetId,
        userId: user.id,
        name: resolvedName,
        color: resolvedColor,
        avatar: resolvedAvatar,
      }
      useExpenseStore.getState().addMember(member)
    }

    useExpenseStore.getState().setActiveMember(targetId)
  } catch {
    // Silently fail — não pode bloquear o onboarding se isso falhar
  }
}

export async function autoAddMemberOnHousehold(
  householdId?: string,
  override?: { name?: string; color?: string; avatar?: MemberAvatar }
): Promise<void> {
  return syncMyMemberProfile(householdId, override)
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

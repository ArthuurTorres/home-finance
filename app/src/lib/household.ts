import { supabase } from './supabase'

/**
 * Camada de acesso à casa compartilhada. Toda a persistência de dados é feita
 * por `sync.ts`; aqui só se resolve *qual* casa o usuário está usando e quem
 * participa dela.
 */

export interface Household {
  id: string
  name: string
  invite_code: string
  owner_id: string
  owner_name?: string | null
}

export interface HouseholdMemberInfo {
  user_id: string
  role: 'owner' | 'member'
  joined_at: string
  display_name: string | null
  email: string | null
}

/** Casa do usuário logado (a primeira da qual ele participa), ou null se ainda não tem. */
export async function fetchMyHousehold(): Promise<Household | null> {
  const { data: links, error: linkError } = await supabase
    .from('household_members')
    .select('household_id')
    .limit(1)

  if (linkError) throw linkError
  const householdId = links?.[0]?.household_id
  if (!householdId) return null

  const { data, error } = await supabase
    .from('households')
    .select('id, name, invite_code, owner_id')
    .eq('id', householdId)
    .single()

  if (error) throw error

  let ownerName: string | null = null
  try {
    const { data: ownerProfile } = await supabase
      .from('profiles')
      .select('display_name')
      .eq('user_id', data.owner_id)
      .maybeSingle()
    ownerName = ownerProfile?.display_name ?? null
  } catch {
    // perfil opcional
  }

  return { ...data, owner_name: ownerName }
}

/** Cria a casa do usuário e devolve o id. */
export async function createHousehold(name: string): Promise<string> {
  const { data, error } = await supabase.rpc('create_household', { p_name: name })
  if (error) throw error
  return data as string
}

/** Entra numa casa pelo código de convite e devolve o id. */
export async function joinHousehold(code: string): Promise<string> {
  const { data, error } = await supabase.rpc('join_household', { p_code: code })
  if (error) throw error
  return data as string
}

/** Sai da casa atual. O dono não pode sair enquanto houver outras pessoas. */
export async function leaveHousehold(): Promise<void> {
  const { error } = await supabase.rpc('leave_household')
  if (error) throw error
}

export async function renameHousehold(name: string): Promise<void> {
  const { error } = await supabase.rpc('rename_household', { p_name: name })
  if (error) throw error
}

export async function regenerateInviteCode(): Promise<string> {
  const { data, error } = await supabase.rpc('regenerate_invite_code')
  if (error) throw error
  return data as string
}

/** Remove alguém da casa (só o dono). O que for pessoal vai com a pessoa. */
export async function removeHouseholdMember(userId: string): Promise<void> {
  const { error } = await supabase.rpc('remove_household_member', { p_user_id: userId })
  if (error) throw error
}

/** Passa a posse da casa para outra pessoa (só o dono). */
export async function transferOwnership(userId: string): Promise<void> {
  const { error } = await supabase.rpc('transfer_household_ownership', { p_user_id: userId })
  if (error) throw error
}

/** Pessoas da casa, com o nome do perfil quando existir. */
export async function fetchHouseholdMembers(householdId: string): Promise<HouseholdMemberInfo[]> {
  const { data: links, error: linkError } = await supabase
    .from('household_members')
    .select('user_id, role, joined_at')
    .eq('household_id', householdId)
    .order('joined_at', { ascending: true })

  if (linkError) throw linkError
  if (!links?.length) return []

  const { data: profiles, error: profileError } = await supabase
    .from('profiles')
    .select('user_id, display_name')
    .in('user_id', links.map((link) => link.user_id))

  if (profileError) throw profileError

  const nameById = new Map((profiles ?? []).map((p) => [p.user_id, p.display_name]))
  return links.map((link) => ({
    user_id: link.user_id,
    role: link.role as 'owner' | 'member',
    joined_at: link.joined_at,
    display_name: nameById.get(link.user_id) ?? null,
    email: null,
  }))
}
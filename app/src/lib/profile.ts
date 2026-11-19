import { supabase } from './supabase'

export interface UserProfile {
  user_id: string
  display_name: string | null
  phone: string | null
  avatar: string | null
  color: string | null
  onboarded_at: string | null
  created_at: string
  updated_at: string
}

/** Returns the profile row for the current auth user, creating it if needed */
export async function getMyProfile(): Promise<UserProfile | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null

  // A linha pode não existir (contas criadas antes da tabela): cria antes de ler.
  const { error: ensureError } = await supabase.rpc('ensure_profile', {
    p_display_name: (user.user_metadata?.display_name as string | undefined) ?? undefined,
  })
  if (ensureError) throw ensureError

  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('user_id', user.id)
    .single()

  if (error && error.code !== 'PGRST116') throw error
  return data ?? null
}

/** Updates phone, avatar, color (partial – pass only what changed) */
export async function updateMyProfile(changes: {
  phone?: string | null
  avatar?: string | null
  color?: string | null
}): Promise<UserProfile | null> {
  const { data, error } = await supabase.rpc('update_my_profile', {
    p_phone: changes.phone ?? undefined,
    p_avatar: changes.avatar ?? undefined,
    p_color: changes.color ?? undefined,
  })

  if (error) throw error
  return (data as UserProfile) ?? null
}

/** Updates display_name (via direct UPDATE so it does not go through the phone/avatar/color RPC) */
export async function updateDisplayName(name: string): Promise<void> {
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return

  const { error } = await supabase
    .from('profiles')
    .update({ display_name: name, updated_at: new Date().toISOString() })
    .eq('user_id', user.id)

  if (error) throw error
}

/** Changes the user's email (sends a confirmation email to the new address) */
export async function changeEmail(newEmail: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ email: newEmail as `${string}@${string}` })
  if (error) throw error
}

/** Changes the user's password */
export async function changePassword(newPassword: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ password: newPassword as string })
  if (error) throw error
}

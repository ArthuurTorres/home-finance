#!/usr/bin/env node
/**
 * Usuário de teste do onboarding.
 *
 * Cria (ou restaura) uma conta descartável cujo `profiles.onboarded_at` fica nulo,
 * que é a condição que faz o tour de boas-vindas abrir no App.
 *
 * Uso (as credenciais vêm do cofre do Forge):
 *   forge-vault run --env SUPABASE_URL=vault:project_url:valor \
 *                   --env SUPABASE_SERVICE_ROLE=vault:service_role:valor \
 *                   -- node scripts/test-user.mjs create
 *
 *   ... delete   remove a conta (os dados caem junto por ON DELETE CASCADE)
 *
 * Sem subcomando, `create` roda de novo — é idempotente: se a conta já existe,
 * só zera a marca do onboarding e garante a casa, para poder testar de novo.
 */

const URL_BASE = (process.env.SUPABASE_URL || '').replace(/\/+$/, '')
const KEY = process.env.SUPABASE_SERVICE_ROLE || ''

const EMAIL = process.env.TEST_USER_EMAIL || 'onboarding.teste@homefinance.test'
const PASSWORD = process.env.TEST_USER_PASSWORD || 'Testar@2026'
const DISPLAY_NAME = 'Usuário de Teste'
const HOUSEHOLD_NAME = 'Casa de Teste'

if (!URL_BASE || !KEY) {
  console.error('Faltam SUPABASE_URL e/ou SUPABASE_SERVICE_ROLE no ambiente.')
  process.exit(1)
}

const headers = {
  apikey: KEY,
  Authorization: `Bearer ${KEY}`,
  'Content-Type': 'application/json',
}

async function call(path, init = {}) {
  const res = await fetch(`${URL_BASE}${path}`, {
    ...init,
    headers: { ...headers, ...(init.headers || {}) },
  })
  const text = await res.text()
  const body = text ? JSON.parse(text) : null
  if (!res.ok) {
    throw new Error(`${init.method || 'GET'} ${path} → ${res.status} ${text.slice(0, 300)}`)
  }
  return body
}

async function findUser() {
  const data = await call('/auth/v1/admin/users?page=1&per_page=200')
  const users = Array.isArray(data) ? data : data?.users || []
  return users.find((u) => (u.email || '').toLowerCase() === EMAIL.toLowerCase()) || null
}

async function ensureUser() {
  const existing = await findUser()
  if (existing) return existing

  return call('/auth/v1/admin/users', {
    method: 'POST',
    body: JSON.stringify({
      email: EMAIL,
      password: PASSWORD,
      email_confirm: true,
      user_metadata: { display_name: DISPLAY_NAME },
    }),
  })
}

/** Cria a casa pessoal do usuário de teste, se ele ainda não tiver uma. */
async function ensureHousehold(userId) {
  const links = await call(
    `/rest/v1/household_members?user_id=eq.${userId}&select=household_id`,
  )
  if (links?.length) return links[0].household_id

  const inviteCode = `TESTE${Math.random().toString(36).slice(2, 7).toUpperCase()}`
  const [household] = await call('/rest/v1/households?select=id', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({
      name: HOUSEHOLD_NAME,
      invite_code: inviteCode,
      owner_id: userId,
    }),
  })

  await call('/rest/v1/household_members', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({
      household_id: household.id,
      user_id: userId,
      role: 'owner',
    }),
  })

  return household.id
}

/** Perfil com onboarded_at nulo: é isso que marca a conta como "nova". */
async function resetOnboarding(userId, householdId) {
  await call('/rest/v1/profiles?on_conflict=user_id', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify([
      {
        user_id: userId,
        display_name: DISPLAY_NAME,
        onboarded_at: null,
        updated_at: new Date().toISOString(),
      },
    ]),
  })

  const [profile] = await call(
    `/rest/v1/profiles?user_id=eq.${userId}&select=user_id,display_name,onboarded_at`,
  )
  if (!profile) throw new Error('Perfil não foi gravado.')
  if (profile.onboarded_at !== null) {
    throw new Error(`onboarded_at não ficou nulo (${profile.onboarded_at}).`)
  }
  return { profile, householdId }
}

async function main() {
  const action = process.argv[2] || 'create'

  if (action === 'delete') {
    const user = await findUser()
    if (!user) {
      console.log('Nada para remover: a conta de teste não existe.')
      return
    }
    await call(`/auth/v1/admin/users/${user.id}`, { method: 'DELETE' })
    console.log(`Conta de teste removida (${EMAIL}).`)
    return
  }

  if (action !== 'create') {
    console.error(`Subcomando desconhecido: ${action}. Use create ou delete.`)
    process.exit(1)
  }

  const user = await ensureUser()
  const householdId = await ensureHousehold(user.id)
  await resetOnboarding(user.id, householdId)

  console.log('Usuário de teste pronto — entra como conta nova (tour abre no login).')
  console.log(`  e-mail : ${EMAIL}`)
  console.log(`  senha  : ${PASSWORD}`)
  console.log(`  casa   : ${householdId}`)
  console.log(`  id     : ${user.id}`)
  console.log('\nPara testar de novo depois de concluir o tour, rode este comando outra vez.')
}

main().catch((err) => {
  console.error(err.message)
  process.exit(1)
})
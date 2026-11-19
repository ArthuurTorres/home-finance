/**
 * Prova de ponta a ponta do usuário de teste, pelo mesmo caminho do app:
 * login com a chave anônima e, com o token do usuário, as consultas que o
 * onboarding usa (perfil com onboarded_at, vínculo com a casa).
 */
const URL_BASE = (process.env.SUPABASE_URL || '').replace(/\/+$/, '')
const ANON = process.env.SUPABASE_ANON || ''
const EMAIL = process.env.TEST_USER_EMAIL || 'onboarding.teste@homefinance.test'
const PASSWORD = process.env.TEST_USER_PASSWORD || 'Testar@2026'

if (!URL_BASE || !ANON) {
  console.error('Faltam SUPABASE_URL e/ou SUPABASE_ANON.')
  process.exit(1)
}

const res = await fetch(`${URL_BASE}/auth/v1/token?grant_type=password`, {
  method: 'POST',
  headers: { apikey: ANON, 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
})
const session = await res.json()

if (!res.ok) {
  console.log(`LOGIN: ${res.status} ${JSON.stringify(session).slice(0, 200)}`)
  process.exit(1)
}

console.log(`LOGIN: ${res.status} OK (${session.user.email})`)

const asUser = {
  apikey: ANON,
  Authorization: `Bearer ${session.access_token}`,
}

async function q(path) {
  const r = await fetch(`${URL_BASE}/rest/v1/${path}`, { headers: asUser })
  return { status: r.status, body: await r.json() }
}

const profile = await q(`profiles?user_id=eq.${session.user.id}&select=display_name,onboarded_at`)
console.log(`PERFIL: ${profile.status} ${JSON.stringify(profile.body)}`)

const links = await q('household_members?select=household_id,role')
console.log(`VINCULO: ${links.status} ${JSON.stringify(links.body)}`)

const hh = links.body?.[0]?.household_id
if (hh) {
  const house = await q(`households?id=eq.${hh}&select=name,invite_code`)
  console.log(`CASA: ${house.status} ${JSON.stringify(house.body)}`)
}

const pending = profile.body?.[0]?.onboarded_at === null && !!links.body?.length
console.log(`\nTOUR ABRE NO LOGIN: ${pending ? 'SIM' : 'NAO'}`)
process.exit(pending ? 0 : 1)
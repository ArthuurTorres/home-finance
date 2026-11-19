import { supabase } from './supabase'
import {
  useExpenseStore,
  type ExpenseState,
} from '../store/useExpenseStore'

import { DEFAULT_CATEGORIES, DEFAULT_DASHBOARD_ORDER, mergeDashboardOrder } from '../utils/finance'
import type { Expense, Bank, CreditCardDef, Member, SavingsGoal, BudgetMap, Scope } from '../utils/finance'
import type { Database } from './supabase.types'

type Tables = Database['public']['Tables']
type ExpenseRow = Tables['expenses']['Row']

/** Instantâneo completo dos dados do usuário, no formato que a store usa. */
export interface Snapshot {
  expenses: Expense[]
  banks: Bank[]
  cards: CreditCardDef[]
  members: Member[]
  goals: SavingsGoal[]
  budgets: BudgetMap
  categories: string[]
  categoryIcons: Record<string, string>
  activeMemberId: string | null
  dashboardOrder: string[]
  householdId: string
  scope: Scope
}

// ── Mapeadores ──────────────────────────────────────────────────────────────

const iso = (value: string) => new Date(value).toISOString()

const rowToExpense = (r: ExpenseRow): Expense => ({
  id: r.id,
  description: r.description,
  date: iso(r.date),
  amount: r.amount_cents,
  dueDay: r.due_day,
  installments: r.installments,
  paidInstallments: r.paid_installments,
  isPaid: r.is_paid,
  isRecurring: r.is_recurring,
  category: r.category,
  cardId: r.card_id,
  bankId: r.bank_id ?? undefined,
  type: r.type,
  memberId: r.member_id ?? undefined,
  essentiality: r.essentiality,
  tags: r.tags?.length ? r.tags : undefined,
  scope: r.scope === 'personal' ? 'personal' : 'house',
})

const expenseToRow = (e: Expense, userId: string, householdId: string, scope: Scope): Tables['expenses']['Insert'] => ({
  id: e.id,
  user_id: userId,
  household_id: householdId,
  description: e.description,
  date: iso(e.date),
  amount_cents: e.amount,
  due_day: e.dueDay,
  installments: e.installments,
  paid_installments: e.paidInstallments,
  is_paid: e.isPaid,
  is_recurring: e.isRecurring,
  category: e.category,
  card_id: e.cardId,
  bank_id: e.bankId ?? null,
  type: e.type,
  member_id: e.memberId ?? null,
  essentiality: e.essentiality ?? null,
  tags: e.tags ?? [],
  scope: (e.scope ?? scope) === 'personal' ? 'personal' : 'house',
})

// ── Leitura ─────────────────────────────────────────────────────────────────

/** O PostgREST corta em max_rows (1000 neste projeto); sem paginar, o prune apagaria o excedente. */
// Precisa ser menor que o max_rows do PostgREST (1000 neste projeto): se a
// página voltar truncada o laço acharia que acabou e o prune apagaria o resto.
const PAGE_SIZE = 500

async function readAll<Row>(
  run: (from: number, to: number) => PromiseLike<{ data: Row[] | null; error: { message: string } | null }>
): Promise<Row[]> {
  const rows: Row[] = []
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await run(from, from + PAGE_SIZE - 1)
    if (error) throw new Error(error.message)
    const page = data ?? []
    rows.push(...page)
    if (page.length < PAGE_SIZE) return rows
  }
}

export async function fetchSnapshot(userId: string, householdId: string, scope: Scope): Promise<Snapshot> {
  const [expenses, banks, cards, members, goals, budgets, categories, prefs] = await Promise.all([
    readAll((from, to) => supabase.from('expenses').select('*').eq('household_id', householdId).eq('scope', scope).order('date', { ascending: false }).order('id').range(from, to)),
    readAll((from, to) => supabase.from('banks').select('*').eq('household_id', householdId).eq('scope', scope).order('id').range(from, to)),
    readAll((from, to) => supabase.from('cards').select('*').eq('household_id', householdId).eq('scope', scope).order('id').range(from, to)),
    readAll((from, to) => supabase.from('members').select('*').eq('household_id', householdId).order('id').range(from, to)),
    readAll((from, to) => supabase.from('goals').select('*').eq('household_id', householdId).eq('scope', scope).order('id').range(from, to)),
    readAll((from, to) => supabase.from('budgets').select('*').eq('household_id', householdId).eq('scope', scope).order('category').order('owner_id').range(from, to)),
    readAll((from, to) => supabase.from('categories').select('*').eq('household_id', householdId).eq('scope', scope).order('name').order('owner_id').range(from, to)),
    readAll((from, to) => supabase.from('preferences').select('*').eq('user_id', userId).range(from, to)),
  ])

  const preference = (prefs as Tables['preferences']['Row'][])[0]

  return {
    householdId,
    scope,
    expenses: (expenses as ExpenseRow[]).map(rowToExpense),
    banks: (banks as Tables['banks']['Row'][]).map((b) => ({ id: b.id, name: b.name, color: b.color })),
    cards: (cards as Tables['cards']['Row'][]).map((c) => ({ id: c.id, name: c.name, color: c.color })),
    members: (members as Tables['members']['Row'][]).map((m) => ({
      id: m.id,
      name: m.name,
      color: m.color,
      avatar: (m.avatar as Member['avatar']) ?? undefined,
    })),
    goals: (goals as Tables['goals']['Row'][]).map((g) => ({
      id: g.id,
      name: g.name,
      targetAmount: g.target_cents,
      currentAmount: g.current_cents,
      deadline: g.deadline ?? undefined,
      color: g.color ?? undefined,
    })),
    budgets: Object.fromEntries(
      (budgets as Tables['budgets']['Row'][]).map((b) => [b.category, b.limit_cents])
    ) as BudgetMap,
    categories: (categories as Tables['categories']['Row'][]).map((c) => c.name),
    categoryIcons: Object.fromEntries(
      (categories as Tables['categories']['Row'][]).filter((c) => c.icon).map((c) => [c.name, c.icon as string])
    ),
    activeMemberId: preference?.active_member_id ?? null,
    dashboardOrder: mergeDashboardOrder(
      preference?.dashboard_order ?? [],
      DEFAULT_DASHBOARD_ORDER
    ),
  }
}

// ── Escrita ─────────────────────────────────────────────────────────────────

const chunk = <T,>(list: T[], size = 200) => {
  const out: T[][] = []
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size))
  return out
}

async function upsertAll<T>(table: keyof Tables, rows: T[]) {
  for (const part of chunk(rows)) {
    const { error } = await supabase.from(table as 'expenses').upsert(part as never, {
      onConflict:
        table === 'categories' ? 'household_id,owner_id,name' :
        table === 'budgets'    ? 'household_id,owner_id,category' :
        table === 'banks'      ? 'household_id,owner_id,id' :
        table === 'cards'      ? 'household_id,owner_id,id' :
        'id',
    })
    if (error) throw new Error(`${table}: ${error.message}`)
  }
}

async function prune(table: 'expenses' | 'banks' | 'cards' | 'goals', column: 'id', householdId: string, scope: Scope, ids: string[]) {
  const query = supabase.from(table).delete().eq('household_id', householdId).eq('scope', scope)
  const { error } = ids.length ? await query.not(column, 'in', `(${ids.map((id) => `"${id}"`).join(',')})`) : await query
  if (error) throw new Error(`${table}: ${error.message}`)
}

async function pruneByText(table: 'categories' | 'budgets', column: 'name' | 'category', householdId: string, scope: Scope, values: string[]) {
  const query = supabase.from(table).delete().eq('household_id', householdId).eq('scope', scope)
  const { error } = values.length
    ? await query.not(column, 'in', `(${values.map((v) => `"${v.replace(/"/g, '\\"')}"`).join(',')})`)
    : await query
  if (error) throw new Error(`${table}: ${error.message}`)
}

export async function pushSnapshot(snapshot: Snapshot, userId: string): Promise<void> {
  const ids = (list: { id: string }[]) => list.map((item) => item.id)
  const { householdId, scope } = snapshot

  await upsertAll('expenses', snapshot.expenses.map((e) => expenseToRow(e, userId, householdId, scope)))
  await upsertAll('banks', snapshot.banks.map((b) => ({ household_id: householdId, scope, id: b.id, name: b.name, color: b.color })))
  await upsertAll('cards', snapshot.cards.map((c) => ({ household_id: householdId, scope, id: c.id, name: c.name, color: c.color })))
  await upsertAll(
    'members',
    snapshot.members.map((m) => ({ household_id: householdId, id: m.id, name: m.name, color: m.color, avatar: m.avatar ?? null }))
  )
  await upsertAll(
    'goals',
    snapshot.goals.map((g) => ({
      id: g.id,
      household_id: householdId,
      scope,
      name: g.name,
      target_cents: g.targetAmount,
      current_cents: g.currentAmount,
      deadline: g.deadline ?? null,
      color: g.color ?? null,
    }))
  )
  await upsertAll(
    'budgets',
    Object.entries(snapshot.budgets).map(([category, limit]) => ({ household_id: householdId, scope, category, limit_cents: limit }))
  )
  await upsertAll(
    'categories',
    snapshot.categories.map((name) => ({ household_id: householdId, scope, name, icon: snapshot.categoryIcons[name] ?? null }))
  )

  const { error: prefError } = await supabase.from('preferences').upsert(
    [{ user_id: userId, dashboard_order: snapshot.dashboardOrder, active_member_id: snapshot.activeMemberId }],
    { onConflict: 'user_id' }
  )
  if (prefError) throw new Error(`preferences: ${prefError.message}`)

  // members não tem escopo (são rótulos da casa): só poda quando a casa é o escopo ativo,
  // senão a lista de um escopo pessoal apagaria as pessoas da casa.
  if (scope === 'house') {
    const memberIds = ids(snapshot.members)
    const { error: membersError } = await supabase
      .from('members')
      .delete()
      .eq('household_id', householdId)
      .not('id', 'in', `(${memberIds.map((id) => `"${id}"`).join(',')})`)
    if (membersError) throw new Error(`members: ${membersError.message}`)
  }

  await prune('expenses', 'id', householdId, scope, ids(snapshot.expenses))
  await prune('banks',    'id', householdId, scope, ids(snapshot.banks))
  await prune('cards',    'id', householdId, scope, ids(snapshot.cards))
  await prune('goals',    'id', householdId, scope, ids(snapshot.goals))
  await pruneByText('budgets', 'category', householdId, scope, Object.keys(snapshot.budgets))
  await pruneByText('categories', 'name', householdId, scope, snapshot.categories)
}

// ── Ponte com a store ───────────────────────────────────────────────────────

type PersistedState = Pick<
  ExpenseState,
  | 'expenses'
  | 'banks'
  | 'cards'
  | 'members'
  | 'goals'
  | 'budgets'
  | 'categories'
  | 'categoryIcons'
  | 'activeMemberId'
  | 'dashboardOrder'
>

export const snapshotOf = (state: PersistedState, householdId: string, scope: Scope): Snapshot => ({
  householdId,
  scope,
  expenses: state.expenses,
  banks: state.banks,
  cards: state.cards,
  members: state.members,
  goals: state.goals,
  budgets: state.budgets,
  categories: state.categories,
  categoryIcons: state.categoryIcons,
  activeMemberId: state.activeMemberId,
  dashboardOrder: state.dashboardOrder,
})

export function applySnapshot(snapshot: Snapshot, isScopeChange = false): void {
  const { cards: snapCards, ...rest } = snapshot
  const current = useExpenseStore.getState()
  const snapCardIds = new Set(snapCards.map((c) => c.id))

  if (isScopeChange) {
    // Na troca de escopo, o snapshot do servidor é a fonte única da verdade.
    // Não preservamos cards/members/categorias locais para evitar que itens
    // deletados no perfil anterior ressurgam.
    useExpenseStore.setState({
      ...rest,
      cards: snapCards,
      members: snapshot.members,
      goals: snapshot.goals,
      budgets: snapshot.budgets,
      categories: snapshot.categories.length > 0 ? snapshot.categories : [...DEFAULT_CATEGORIES],
      categoryIcons: snapshot.categoryIcons,
      activeMemberId: snapshot.activeMemberId,
      dashboardOrder: snapshot.dashboardOrder,
    })
    return
  }

  // Mantém cards locais que foram deletados (não estão no snapshot do servidor),
  // mas adiciona/atualiza cards do servidor que não existem localmente.
  // Isso evita que cartões padrão do servidor reapareçam após o usuário deletá-los.
  const preservedCards = current.cards.filter((c) => !snapCardIds.has(c.id))
  const mergedCards = [...new Set([...preservedCards, ...snapCards])]

  // Categorias: o snapshot do servidor é a fonte da verdade.
  // Se o servidor tem categorias (incluindo array vazio), usa elas.
  // Só cai nos padrões quando o servidor não tem nenhuma categoria registrada.
  const finalCategories = snapshot.categories.length > 0
    ? snapshot.categories
    : (current.categories.length > 0 ? current.categories : [...DEFAULT_CATEGORIES])

  // Preservação para members: mantém membros locais não presentes no snapshot.
  const snapMemberIds = new Set(snapshot.members.map((m) => m.id))
  const preservedMembers = current.members.filter((m) => !snapMemberIds.has(m.id))
  const mergedMembers = [...new Map([...preservedMembers, ...snapshot.members].map((m) => [m.id, m])).values()]

  useExpenseStore.setState({
    ...rest,
    cards: mergedCards,
    members: mergedMembers,
    goals: snapshot.goals,
    budgets: snapshot.budgets,
    categories: finalCategories,
    categoryIcons: snapshot.categoryIcons,
    activeMemberId: snapshot.activeMemberId,
    dashboardOrder: snapshot.dashboardOrder,
  })
}

const isPristine = (snapshot: Snapshot) =>
  snapshot.expenses.length === 0 &&
  snapshot.banks.length === 0 &&
  snapshot.cards.length === 0 &&
  snapshot.categories.length === 0

/**
 * Primeira ligação da conta: se o banco está vazio, sobe o que já existe no
 * navegador; se já tem dados, eles mandam (o navegador é sobrescrito).
 */
export async function bootstrapSync(userId: string, householdId: string, scope: Scope): Promise<'uploaded' | 'downloaded' | 'empty'> {
  const remote = await fetchSnapshot(userId, householdId, scope)
  // Troca de escopo quando a store já está em outro escopo (o setActiveScope
  // reseta os dados locais antes de o fetch resolver).
  const isScopeChange = useExpenseStore.getState().activeScope !== scope

  if (isPristine(remote)) {
    const local = snapshotOf(useExpenseStore.getState(), householdId, scope)
    const hasLocal = local.expenses.length > 0 || local.banks.length > 0 || local.categories.length > 0
    if (!hasLocal) return 'empty'
    await pushSnapshot(local, userId)
    return 'uploaded'
  }

  applySnapshot(remote, isScopeChange)
  return 'downloaded'
}

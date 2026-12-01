import { supabase } from './supabase'
import {
  useExpenseStore,
  type ExpenseState,
} from '../store/useExpenseStore'

import { DEFAULT_CATEGORIES, DEFAULT_DASHBOARD_ORDER, mergeDashboardOrder } from '../utils/finance'
import { decodeCategoryIcon, encodeCategoryIcon } from '../utils/categoryIcons'
import type { Expense, Bank, CreditCardDef, Member, SavingsGoal, BudgetMap, Scope, TransactionType } from '../utils/finance'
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
  categoryTypes?: Record<string, TransactionType>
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
  const scoped = <T extends { eq: (col: string, val: string) => T }>(q: T): T =>
    scope === 'personal' ? q.eq('owner_id', userId) : q

  const [expenses, banks, cards, members, goals, budgets, categories, prefs] = await Promise.all([
    readAll((from, to) => scoped(supabase.from('expenses').select('*').eq('household_id', householdId).eq('scope', scope)).order('date', { ascending: false }).order('id').range(from, to)),
    readAll((from, to) => scoped(supabase.from('banks').select('*').eq('household_id', householdId).eq('scope', scope)).order('id').range(from, to)),
    readAll((from, to) => scoped(supabase.from('cards').select('*').eq('household_id', householdId).eq('scope', scope)).order('id').range(from, to)),
    readAll((from, to) => supabase.from('members').select('*').eq('household_id', householdId).order('id').range(from, to)),
    readAll((from, to) => scoped(supabase.from('goals').select('*').eq('household_id', householdId).eq('scope', scope)).order('id').range(from, to)),
    readAll((from, to) => scoped(supabase.from('budgets').select('*').eq('household_id', householdId).eq('scope', scope)).order('category').order('owner_id').range(from, to)),
    readAll((from, to) => scoped(supabase.from('categories').select('*').eq('household_id', householdId).eq('scope', scope)).order('name').order('owner_id').range(from, to)),
    readAll((from, to) => supabase.from('preferences').select('*').eq('user_id', userId).range(from, to)),
  ])

  const preference = (prefs as Tables['preferences']['Row'][])[0]

  const categoryRows = categories as Tables['categories']['Row'][]
  const decodedCategories = categoryRows.map((c) => ({
    name: c.name,
    ...decodeCategoryIcon(c.icon),
  }))

  const mappedCards: CreditCardDef[] = (cards as Array<Tables['cards']['Row'] & {
    limit_cents?: number | null
    closing_day?: number | null
    due_day?: number | null
    bank_id?: string | null
  }>).map((c) => ({
    id: c.id,
    name: c.name,
    color: c.color,
    ...(typeof c.limit_cents === 'number' && c.limit_cents > 0 ? { limitCents: c.limit_cents } : {}),
    ...(typeof c.closing_day === 'number' && c.closing_day >= 1 ? { closingDay: c.closing_day } : {}),
    ...(typeof c.due_day === 'number' && c.due_day >= 1 ? { dueDay: c.due_day } : {}),
    ...(typeof c.bank_id === 'string' && c.bank_id.length > 0 ? { bankId: c.bank_id } : {}),
  }))

  const mappedExpenses = (expenses as ExpenseRow[]).map(rowToExpense)
  const mappedBanks = (banks as Tables['banks']['Row'][]).map((b) => ({ id: b.id, name: b.name, color: b.color }))
  const mappedMembers = (members as Tables['members']['Row'][]).map((m) => ({
    id: m.id,
    name: m.name,
    color: m.color,
    avatar: (m.avatar as Member['avatar']) ?? undefined,
    ...(m.user_id ? { userId: m.user_id } : {}),
  }))
  const mappedGoals = (goals as Tables['goals']['Row'][]).map((g) => ({
    id: g.id,
    name: g.name,
    targetAmount: g.target_cents,
    currentAmount: g.current_cents,
    deadline: g.deadline ?? undefined,
    color: g.color ?? undefined,
  }))
  const mappedBudgets = Object.fromEntries(
    (budgets as Tables['budgets']['Row'][]).map((b) => [b.category, b.limit_cents])
  ) as BudgetMap
  const mappedCategoryNames = decodedCategories.map((c) => c.name)

  recordKnownKeys(householdId, scope, {
    expenses: mappedExpenses.map((e) => e.id),
    banks: mappedBanks.map((b) => b.id),
    cards: mappedCards.map((c) => c.id),
    goals: mappedGoals.map((g) => g.id),
    budgets: Object.keys(mappedBudgets),
    categories: mappedCategoryNames,
    members: mappedMembers.map((m) => m.id),
  })

  return {
    householdId,
    scope,
    expenses: mappedExpenses,
    banks: mappedBanks,
    cards: mappedCards,
    members: mappedMembers,
    goals: mappedGoals,
    budgets: mappedBudgets,
    categories: mappedCategoryNames,
    categoryIcons: Object.fromEntries(
      decodedCategories.filter((c) => c.icon).map((c) => [c.name, c.icon as string])
    ),
    categoryTypes: Object.fromEntries(
      decodedCategories.filter((c) => c.type === 'income').map((c) => [c.name, 'income' as const])
    ),
    activeMemberId: preference?.active_member_id ?? null,
    dashboardOrder: mergeDashboardOrder(
      preference?.dashboard_order ?? [],
      DEFAULT_DASHBOARD_ORDER
    ),
  }
}

// Rastreia IDs já conhecidos do servidor para cada (householdId, scope), evitando que
// um push apague itens recém-criados por outro integrante da casa em paralelo.
interface KnownKeys {
  expenses: Set<string>
  banks: Set<string>
  cards: Set<string>
  goals: Set<string>
  budgets: Set<string>
  categories: Set<string>
  members: Set<string>
}

const knownKeysByScope = new Map<string, KnownKeys>()
let supportsCardMeta = true
let supportsCardBankLink = true

function scopeCacheKey(householdId: string, scope: Scope): string {
  return `${householdId}:${scope}`
}

function recordKnownKeys(
  householdId: string,
  scope: Scope,
  keys: { [K in keyof KnownKeys]: string[] }
): void {
  knownKeysByScope.set(scopeCacheKey(householdId, scope), {
    expenses: new Set(keys.expenses),
    banks: new Set(keys.banks),
    cards: new Set(keys.cards),
    goals: new Set(keys.goals),
    budgets: new Set(keys.budgets),
    categories: new Set(keys.categories),
    members: new Set(keys.members),
  })
}

export function clearKnownSyncKeys(): void {
  knownKeysByScope.clear()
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

async function pruneDeletedOnly(
  table: 'expenses' | 'banks' | 'cards' | 'goals' | 'categories' | 'budgets' | 'members',
  column: 'id' | 'name' | 'category',
  householdId: string,
  scope: Scope,
  userId: string,
  knownSet: Set<string> | undefined,
  currentValues: string[]
) {
  if (!knownSet || knownSet.size === 0) return
  const currentSet = new Set(currentValues)
  const deleted = [...knownSet].filter((v) => !currentSet.has(v))
  if (deleted.length === 0) return

  if (table === 'members') {
    const { error } = await supabase
      .from('members')
      .delete()
      .eq('household_id', householdId)
      .in('id', deleted)
    if (error) throw new Error(`${table}: ${error.message}`)
    return
  }

  let query = supabase.from(table as 'expenses').delete().eq('household_id', householdId).eq('scope', scope)
  if (scope === 'personal') query = query.eq('owner_id', userId)
  const { error } = await query.in(column, deleted)
  if (error) throw new Error(`${table}: ${error.message}`)
}

export async function pushSnapshot(snapshot: Snapshot, userId: string): Promise<void> {
  const ids = (list: { id: string }[]) => list.map((item) => item.id)
  const { householdId, scope } = snapshot

  await upsertAll('expenses', snapshot.expenses.map((e) => expenseToRow(e, userId, householdId, scope)))
  await upsertAll('banks', snapshot.banks.map((b) => ({ household_id: householdId, scope, id: b.id, name: b.name, color: b.color })))

  if (supportsCardMeta) {
    try {
      await upsertAll(
        'cards',
        snapshot.cards.map((c) => ({
          household_id: householdId,
          scope,
          id: c.id,
          name: c.name,
          color: c.color,
          limit_cents: c.limitCents ?? null,
          closing_day: c.closingDay ?? null,
          due_day: c.dueDay ?? null,
          ...(supportsCardBankLink ? { bank_id: c.bankId ?? null } : {}),
        }))
      )
    } catch (err) {
      const msg = (err as Error).message
      if (supportsCardBankLink && msg.includes('bank_id')) {
        supportsCardBankLink = false
        try {
          await upsertAll(
            'cards',
            snapshot.cards.map((c) => ({
              household_id: householdId,
              scope,
              id: c.id,
              name: c.name,
              color: c.color,
              limit_cents: c.limitCents ?? null,
              closing_day: c.closingDay ?? null,
              due_day: c.dueDay ?? null,
            }))
          )
        } catch (err2) {
          const msg2 = (err2 as Error).message
          if (msg2.includes('limit_cents') || msg2.includes('closing_day') || msg2.includes('due_day') || msg2.includes('PGRST204')) {
            supportsCardMeta = false
            await upsertAll('cards', snapshot.cards.map((c) => ({ household_id: householdId, scope, id: c.id, name: c.name, color: c.color })))
          } else {
            throw err2
          }
        }
      } else if (msg.includes('limit_cents') || msg.includes('closing_day') || msg.includes('due_day') || msg.includes('PGRST204')) {
        supportsCardMeta = false
        await upsertAll('cards', snapshot.cards.map((c) => ({ household_id: householdId, scope, id: c.id, name: c.name, color: c.color })))
      } else {
        throw err
      }
    }
  } else {
    await upsertAll('cards', snapshot.cards.map((c) => ({ household_id: householdId, scope, id: c.id, name: c.name, color: c.color })))
  }

  await upsertAll(
    'members',
    snapshot.members.map((m) => ({
      household_id: householdId,
      id: m.id,
      name: m.name,
      color: m.color,
      avatar: m.avatar ?? null,
      ...(m.userId ? { user_id: m.userId } : {}),
    }))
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
    snapshot.categories.map((name) => ({
      household_id: householdId,
      scope,
      name,
      icon: encodeCategoryIcon(snapshot.categoryIcons[name], snapshot.categoryTypes?.[name] ?? 'expense'),
    }))
  )

  const { error: prefError } = await supabase.from('preferences').upsert(
    [{ user_id: userId, dashboard_order: snapshot.dashboardOrder, active_member_id: snapshot.activeMemberId }],
    { onConflict: 'user_id' }
  )
  if (prefError) throw new Error(`preferences: ${prefError.message}`)

  const known = knownKeysByScope.get(scopeCacheKey(householdId, scope))
  const expenseIds = ids(snapshot.expenses)
  const bankIds = ids(snapshot.banks)
  const cardIds = ids(snapshot.cards)
  const goalIds = ids(snapshot.goals)
  const memberIds = ids(snapshot.members)
  const budgetCats = Object.keys(snapshot.budgets)

  // members não tem escopo (são rótulos da casa): só poda quando a casa é o escopo ativo.
  if (scope === 'house') {
    await pruneDeletedOnly('members', 'id', householdId, scope, userId, known?.members, memberIds)
  }

  await pruneDeletedOnly('expenses', 'id', householdId, scope, userId, known?.expenses, expenseIds)
  await pruneDeletedOnly('banks', 'id', householdId, scope, userId, known?.banks, bankIds)
  await pruneDeletedOnly('cards', 'id', householdId, scope, userId, known?.cards, cardIds)
  await pruneDeletedOnly('goals', 'id', householdId, scope, userId, known?.goals, goalIds)
  await pruneDeletedOnly('budgets', 'category', householdId, scope, userId, known?.budgets, budgetCats)
  await pruneDeletedOnly('categories', 'name', householdId, scope, userId, known?.categories, snapshot.categories)

  recordKnownKeys(householdId, scope, {
    expenses: expenseIds,
    banks: bankIds,
    cards: cardIds,
    goals: goalIds,
    budgets: budgetCats,
    categories: snapshot.categories,
    members: scope === 'house' ? memberIds : [...(known?.members ?? [])],
  })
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
  | 'categoryTypes'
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
  categoryTypes: state.categoryTypes,
  activeMemberId: state.activeMemberId,
  dashboardOrder: state.dashboardOrder,
})

export function applySnapshot(snapshot: Snapshot, isScopeChange = false): void {
  const { cards: snapCards, ...rest } = snapshot
  const current = useExpenseStore.getState()
  const snapCardIds = new Set(snapCards.map((c) => c.id))
  const nextCategoryTypes = snapshot.categoryTypes ?? {}
  const localCardById = new Map(current.cards.map((c) => [c.id, c]))
  const hydratedSnapCards = snapCards.map((c) => {
    const local = localCardById.get(c.id)
    if (!local) return c
    return {
      ...c,
      ...(c.limitCents === undefined && local.limitCents !== undefined ? { limitCents: local.limitCents } : {}),
      ...(c.closingDay === undefined && local.closingDay !== undefined ? { closingDay: local.closingDay } : {}),
      ...(c.dueDay === undefined && local.dueDay !== undefined ? { dueDay: local.dueDay } : {}),
    }
  })

  if (isScopeChange) {
    // Na troca de escopo, o snapshot do servidor é a fonte única da verdade.
    // Não preservamos cards/members/categorias locais para evitar que itens
    // deletados no perfil anterior ressurgam.
    useExpenseStore.setState({
      ...rest,
      cards: hydratedSnapCards,
      members: snapshot.members,
      goals: snapshot.goals,
      budgets: snapshot.budgets,
      categories: snapshot.categories.length > 0 ? snapshot.categories : [...DEFAULT_CATEGORIES],
      categoryIcons: snapshot.categoryIcons,
      categoryTypes: nextCategoryTypes,
      activeMemberId: snapshot.activeMemberId,
      dashboardOrder: snapshot.dashboardOrder,
    })
    return
  }

  // Mantém cards locais que foram deletados (não estão no snapshot do servidor),
  // mas adiciona/atualiza cards do servidor que não existem localmente.
  // Isso evita que cartões padrão do servidor reapareçam após o usuário deletá-los.
  const preservedCards = current.cards.filter((c) => !snapCardIds.has(c.id))
  const mergedCards = [...new Set([...preservedCards, ...hydratedSnapCards])]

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
    categoryTypes: nextCategoryTypes,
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

  if (isPristine(remote)) {
    const local = snapshotOf(useExpenseStore.getState(), householdId, scope)
    const hasLocal = local.expenses.length > 0 || local.banks.length > 0 || local.categories.length > 0
    if (!hasLocal) {
      // Escopo novo (ex.: Pessoal vazio na primeira abertura) ainda recebe categorias padrão.
      applySnapshot(remote, true)
      return 'empty'
    }
    await pushSnapshot(local, userId)
    return 'uploaded'
  }

  // O snapshot do servidor para (householdId, scope) é sempre a fonte da verdade no bootstrap.
  applySnapshot(remote, true)
  return 'downloaded'
}

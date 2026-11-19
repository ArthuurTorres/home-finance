import { describe, it, expect, vi, beforeEach } from 'vitest'

const { db, ranges } = vi.hoisted(() => ({
  db: {} as Record<string, unknown[]>,
  ranges: {} as Record<string, Array<[number, number]>>,
}))

vi.mock('./supabase', () => ({
  supabase: {
    from(table: string) {
      const builder = {
        select: () => builder,
        eq: () => builder,
        order: () => builder,
        range: (from: number, to: number) => {
          ;(ranges[table] ??= []).push([from, to])
          return Promise.resolve({ data: (db[table] ?? []).slice(from, to + 1), error: null })
        },
      }
      return builder
    },
  },
}))

const { fetchSnapshot, applySnapshot, snapshotOf } = await import('./sync')
const { DEFAULT_CATEGORIES } = await import('../utils/finance')
const { useExpenseStore } = await import('../store/useExpenseStore')

beforeEach(() => {
  for (const key of Object.keys(db)) delete db[key]
  for (const key of Object.keys(ranges)) delete ranges[key]
})

describe('fetchSnapshot', () => {
  it('pagina até o fim em vez de parar no limite do PostgREST', async () => {
    db.banks = Array.from({ length: 1200 }, (_, i) => ({ id: `b${i}`, name: `Banco ${i}`, color: '#000' }))

    const snapshot = await fetchSnapshot('user-1', 'house-1', 'house')

    expect(snapshot.banks).toHaveLength(1200)
    expect(ranges.banks).toEqual([
      [0, 499],
      [500, 999],
      [1000, 1499],
    ])
  })

  it('para na primeira página quando há menos que o tamanho do bloco', async () => {
    db.banks = [{ id: 'b1', name: 'Nubank', color: '#8A05BE' }]

    const snapshot = await fetchSnapshot('user-1', 'house-1', 'house')

    expect(snapshot.banks).toEqual([{ id: 'b1', name: 'Nubank', color: '#8A05BE' }])
    expect(ranges.banks).toHaveLength(1)
  })
})

describe('applySnapshot', () => {
  const base = {
    householdId: 'house-1',
    scope: 'personal' as const,
    expenses: [],
    banks: [],
    cards: [],
    members: [],
    goals: [],
    budgets: {},
    categoryIcons: {},
    activeMemberId: null,
    dashboardOrder: [],
  }

  it('usa as categorias padrão quando o escopo ainda não tem nenhuma', () => {
    applySnapshot({ ...base, categories: [] })

    expect(useExpenseStore.getState().categories).toEqual([...DEFAULT_CATEGORIES])
  })

  it('mantém as categorias recebidas sem misturar com as do outro escopo', () => {
    applySnapshot({ ...base, categories: ['Terapia'] })

    expect(useExpenseStore.getState().categories).toEqual(['Terapia'])
  })

  it('na troca de escopo, o snapshot do servidor substitui tudo sem preservar estado residual', () => {
    // Estado residual de um perfil anterior (ex.: cartão deletado que ressuscitaria)
    useExpenseStore.setState({
      cards: [{ id: 'card-velho', name: 'Cartão antigo', color: '#000' }],
      members: [{ id: 'member-velho', name: 'Membro antigo', color: '#000' }],
      categories: ['Categoria antiga'],
    })

    applySnapshot({ ...base, categories: [], cards: [{ id: 'card-novo', name: 'Cartão novo', color: '#111' }] }, true)

    const state = useExpenseStore.getState()
    expect(state.cards).toEqual([{ id: 'card-novo', name: 'Cartão novo', color: '#111' }])
    expect(state.members).toEqual([])
    expect(state.categories).toEqual([...DEFAULT_CATEGORIES])
  })
})

describe('snapshotOf', () => {
  it('carimba a casa e o escopo ativos no instantâneo', () => {
    const snapshot = snapshotOf(useExpenseStore.getState(), 'house-9', 'personal')

    expect(snapshot.householdId).toBe('house-9')
    expect(snapshot.scope).toBe('personal')
  })
})

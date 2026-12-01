import { useState, useMemo, useEffect, lazy, Suspense } from 'react'
import { useAuth } from './contexts/AuthContext'
// Gráficos (recharts) e animação do login (gsap) em blocos separados: só baixam quando usados
const LoginScreen = lazy(() => import('./components/LoginScreen/LoginScreen').then(m => ({ default: m.LoginScreen })))
const Projections = lazy(() => import('./components/Projections/Projections').then(m => ({ default: m.Projections })))
const CategoryChart = lazy(() => import('./components/CategoryChart/CategoryChart').then(m => ({ default: m.CategoryChart })))
const CardDashboard = lazy(() => import('./components/CardDashboard/CardDashboard').then(m => ({ default: m.CardDashboard })))
const OnboardingTour = lazy(() => import('./components/OnboardingTour/OnboardingTour').then(m => ({ default: m.OnboardingTour })))
const TransactionModal = lazy(() => import('./components/TransactionModal/TransactionModal').then(m => ({ default: m.TransactionModal })))
const CategoryModal = lazy(() => import('./components/CategoryModal/CategoryModal').then(m => ({ default: m.CategoryModal })))
const CardManagerModal = lazy(() => import('./components/CardManagerModal/CardManagerModal').then(m => ({ default: m.CardManagerModal })))
const BankManagerModal = lazy(() => import('./components/BankManagerModal/BankManagerModal').then(m => ({ default: m.BankManagerModal })))
const MemberManager = lazy(() => import('./components/MemberManager/MemberManager').then(m => ({ default: m.MemberManager })))
const ProfileManager = lazy(() => import('./components/ProfileManager/ProfileManager').then(m => ({ default: m.ProfileManager })))
const HouseholdManager = lazy(() => import('./components/HouseholdManager/HouseholdManager').then(m => ({ default: m.HouseholdManager })))
const ImportModal = lazy(() => import('./components/ImportModal/ImportModal').then(m => ({ default: m.ImportModal })))
import { useExpenseStore } from './store/useExpenseStore'
import { startSync, stopSync } from './lib/syncBridge'
import { fetchMyHousehold, joinHousehold } from './lib/household'
import { clearPendingInvite, getPendingInvite, resolveHouseholdDisplayName } from './lib/invite'
import { isOnboardingPending, finishOnboarding, resetDatabaseOnFirstEntry } from './lib/onboarding'
import { autoAddMemberOnHousehold } from './lib/onboarding'
import { TransactionList } from './components/TransactionList/TransactionList'
import { SmartInsights } from './components/SmartInsights/SmartInsights'
import { BudgetManager } from './components/BudgetManager/BudgetManager'
import { SavingsGoals } from './components/SavingsGoals/SavingsGoals'
import { FinancialSummary } from './components/FinancialSummary/FinancialSummary'
import { ToastContainer } from './components/Toast/Toast'
import { ErrorBoundary } from './components/ErrorBoundary/ErrorBoundary'
import { MemberBalance } from './components/MemberBalance/MemberBalance'
import { FixedExpensesView } from './components/FixedExpensesView/FixedExpensesView'
import { FixedPaymentCalendar } from './components/FixedPaymentCalendar/FixedPaymentCalendar'
import { CardComparison } from './components/CardComparison/CardComparison'
import { FinancialCalendar } from './components/FinancialCalendar/FinancialCalendar'
import { InstallmentMap } from './components/InstallmentMap/InstallmentMap'
import { BudgetAlerts } from './components/BudgetAlerts/BudgetAlerts'
import { DashboardStack } from './components/DashboardStack/DashboardStack'
import { FocusedBlockView } from './components/FocusedBlockView/FocusedBlockView'
import { BankOverview } from './components/BankOverview/BankOverview'
import { BankIncomeList } from './components/BankIncomeList/BankIncomeList'
import { CreditCardList } from './components/CreditCardList/CreditCardList'
import { SidebarCardsSummary } from './components/SidebarCardsSummary/SidebarCardsSummary'
import { SidebarFinancialSummary } from './components/SidebarFinancialSummary/SidebarFinancialSummary'
import { getBankSummary, getFixedExpensesTotal, DEFAULT_CARDS, DASHBOARD_BLOCKS, type CreditCardDef, type DashboardBlockId } from './utils/finance'

type ActiveView = 'overview' | 'fixed' | 'cards' | 'banks'
type CardsPanelMode = 'gallery' | 'compare' | 'detail'

const NAV_STATE_STORAGE_KEY = 'hf_nav_state_v1'
const VALID_VIEWS: readonly ActiveView[] = ['overview', 'fixed', 'cards', 'banks']
const VALID_CARD_MODES: readonly CardsPanelMode[] = ['gallery', 'compare', 'detail']

interface SavedNavState {
  activeView: ActiveView
  selectedCardIds: string[]
  cardsPanelMode: CardsPanelMode
  focusedBlock: DashboardBlockId | null
}

function readSavedNavState(): SavedNavState {
  const fallback: SavedNavState = {
    activeView: 'overview',
    selectedCardIds: [],
    cardsPanelMode: 'gallery',
    focusedBlock: null,
  }
  try {
    const raw = localStorage.getItem(NAV_STATE_STORAGE_KEY)
    if (!raw) return fallback
    const parsed = JSON.parse(raw) as Partial<SavedNavState>
    const activeView = VALID_VIEWS.includes(parsed.activeView as ActiveView)
      ? (parsed.activeView as ActiveView)
      : 'overview'
    const selectedCardIds = Array.isArray(parsed.selectedCardIds)
      ? parsed.selectedCardIds.filter((id): id is string => typeof id === 'string' && id.length > 0)
      : []
    const cardsPanelMode = VALID_CARD_MODES.includes(parsed.cardsPanelMode as CardsPanelMode)
      ? (parsed.cardsPanelMode as CardsPanelMode)
      : 'gallery'
    const focusedBlock =
      typeof parsed.focusedBlock === 'string' &&
      (DASHBOARD_BLOCKS as readonly string[]).includes(parsed.focusedBlock)
        ? (parsed.focusedBlock as DashboardBlockId)
        : null
    return { activeView, selectedCardIds, cardsPanelMode, focusedBlock }
  } catch {
    return fallback
  }
}

export default function App() {
  const { user, loading, signOut } = useAuth()
  // O objeto `user` do Supabase é recriado a cada refresh de token; o id é estável
  // e evita reiniciar a sincronização (e baixar tudo de novo) sem necessidade.
  const userId = user?.id

  const [isModalOpen, setIsModalOpen] = useState(false)
  const editingId = useExpenseStore((s) => s.editingId)
  const setEditingId = useExpenseStore((s) => s.setEditingId)
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false)
  const [isCardManagerOpen, setIsCardManagerOpen] = useState(false)
  const [editingCardInModal, setEditingCardInModal] = useState<CreditCardDef | null>(null)
  const [isBankManagerOpen, setIsBankManagerOpen] = useState(false)
  const [isMemberManagerOpen, setIsMemberManagerOpen] = useState(false)
  const [isHouseholdOpen, setIsHouseholdOpen] = useState(false)
  const [isProfileOpen, setIsProfileOpen] = useState(false)
  const initialNav = useMemo(() => readSavedNavState(), [])
  const [activeView, setActiveView] = useState<ActiveView>(initialNav.activeView)
  const [selectedCardIds, setSelectedCardIds] = useState<string[]>(initialNav.selectedCardIds)
  // Modo do painel de cartões: 'gallery' | 'compare' | 'detail'
  // (detail = CardDashboard de 1 cartão; compare = CardComparison de 2+)
  const [cardsPanelMode, setCardsPanelMode] = useState<CardsPanelMode>(initialNav.cardsPanelMode)
  const [focusedBlock, setFocusedBlock] = useState<DashboardBlockId | null>(initialNav.focusedBlock)

  useEffect(() => {
    try {
      localStorage.setItem(
        NAV_STATE_STORAGE_KEY,
        JSON.stringify({ activeView, selectedCardIds, cardsPanelMode, focusedBlock })
      )
    } catch {
      // ignora em ambiente sem storage
    }
  }, [activeView, selectedCardIds, cardsPanelMode, focusedBlock])
  const [isNavOpen, setIsNavOpen] = useState(false)
  const [householdId, setHouseholdId] = useState<string | null>(null)
  const [resolvingHousehold, setResolvingHousehold] = useState(false)
  const [syncReady, setSyncReady] = useState(false)
  const [joinedHouseName, setJoinedHouseName] = useState<string | null>(null)
  const [householdInviteCode, setHouseholdInviteCode] = useState<string | null>(null)
  const [joinedViaInvite, setJoinedViaInvite] = useState(false)
  const [tourOpen, setTourOpen] = useState(false)
  const [tourPreview, setTourPreview] = useState(false)

  // Captura imediatamente ?join=CODE&house=NOME mesmo antes do login.
  useEffect(() => {
    getPendingInvite()
  }, [])

  // A casa é resolvida antes do sync: sem ela não há como separar os dados
  // de cada família. Quem chegou por link de convite entra direto na residência
  // sem piscar a tela de criar casa.
  const formatHouseholdName = (
    house: { name: string; owner_id: string; owner_name?: string | null }
  ) => {
    const ownerFallback =
      house.owner_name ??
      (house.owner_id === userId
        ? (user?.user_metadata?.display_name as string | undefined) ||
          user?.email?.split('@')[0]
        : null)
    return resolveHouseholdDisplayName(house.name, ownerFallback)
  }

  useEffect(() => {
    let cancelled = false
    if (!userId) {
      setHouseholdId(null)
      setResolvingHousehold(false)
      setSyncReady(false)
      setJoinedHouseName(null)
      setJoinedViaInvite(false)
      useExpenseStore.getState().setHouseholdId(null)
      return
    }

    const pendingInvite = getPendingInvite()
    setResolvingHousehold(true)
    setSyncReady(false)

    ;(async () => {
      try {
        const found = await fetchMyHousehold()
        if (cancelled) return

        if (!found && pendingInvite) {
          try {
            const joinedId = await joinHousehold(pendingInvite.code)
            if (cancelled) return

            clearPendingInvite()
            const joinedHouse = await fetchMyHousehold().catch(() => null)
            if (cancelled) return

            const resolvedName = joinedHouse
              ? formatHouseholdName(joinedHouse)
              : pendingInvite.houseName ?? 'sua nova casa'
            // Garante que quem entra por convite começa vendo a casa compartilhada
            // (com o espaço Pessoal separado na aba ao lado).
            useExpenseStore.getState().setActiveScope('house')
            useExpenseStore.getState().resetForHousehold()
            setHouseholdId(joinedId)
            setJoinedHouseName(resolvedName)
            setHouseholdInviteCode(joinedHouse?.invite_code ?? pendingInvite.code)
            setJoinedViaInvite(true)
            useExpenseStore.getState().setHouseholdId(joinedId)
            useExpenseStore
              .getState()
              .addToast(`Bem-vindo(a) à residência "${resolvedName}"! Você agora faz parte da casa.`, 'success')
          } catch (err) {
            if (cancelled) return
            const message = err instanceof Error ? err.message : 'Código de convite inválido.'
            useExpenseStore
              .getState()
              .addToast(`Não foi possível entrar pelo convite: ${message}`, 'error')
            clearPendingInvite()
            setIsHouseholdOpen(true)
          }
          return
        }

        if (!found) {
          setIsHouseholdOpen(true)
          return
        }

        const resolvedHouseName = formatHouseholdName(found)

        if (pendingInvite) {
          clearPendingInvite()
          if (found.invite_code.toUpperCase() === pendingInvite.code) {
            useExpenseStore
              .getState()
              .addToast(`Você já faz parte da residência "${resolvedHouseName}".`, 'info')
          } else {
            useExpenseStore
              .getState()
              .addToast(
                `Você já participa de "${resolvedHouseName}". Para entrar em "${
                  pendingInvite.houseName ?? 'outra residência'
                }", saia da casa atual em Casa.`,
                'info'
              )
          }
        }

        setHouseholdId(found.id)
        setJoinedHouseName(resolvedHouseName)
        setHouseholdInviteCode(found.invite_code)
        useExpenseStore.getState().setHouseholdId(found.id)
      } catch {
        if (cancelled) return
        useExpenseStore.getState().addToast('Não foi possível abrir sua casa.', 'error')
      } finally {
        if (!cancelled) setResolvingHousehold(false)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [userId])

  // Tour de boas-vindas: só para quem nunca concluiu (o banco guarda a marca).
  // Roda ANTES de liberar o sync para evitar race condition com resetForHousehold().
  useEffect(() => {
    if (!userId || !householdId) {
      setSyncReady(false)
      return
    }
    let cancelled = false
    setSyncReady(false)
    isOnboardingPending()
      .then(async (pending) => {
        if (cancelled) return
        if (!pending) {
          // Atualiza o rótulo do integrante no servidor antes de liberar o sync inicial
          // para evitar race condition com fetchSnapshot trazendo o nome antigo do e-mail.
          await autoAddMemberOnHousehold(householdId).catch(() => {})
          if (cancelled) return
          setSyncReady(true)
          return
        }
        try {
          if (joinedViaInvite) {
            // Quem acabou de entrar por convite só limpa o cache local antes do sync
            // baixar os dados compartilhados da residência — nunca apaga dados da casa.
            useExpenseStore.getState().resetForHousehold()
          } else {
            await resetDatabaseOnFirstEntry()
          }
        } catch {
          // falha na limpeza não pode bloquear o onboarding
        }
        if (cancelled) return
        setSyncReady(true)
        setTourPreview(false)
        setTourOpen(true)
      })
      .catch(() => {
        // falha aqui não pode atrapalhar o uso do app
        if (!cancelled) setSyncReady(true)
      })
    return () => {
      cancelled = true
    }
  }, [userId, householdId, joinedViaInvite])

  useEffect(() => {
    if (!isNavOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsNavOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isNavOpen])

  const activeScope = useExpenseStore((s) => s.activeScope)
  const setActiveScope = useExpenseStore((s) => s.setActiveScope)

  // A direção é definida antes da troca para que o novo painel já monte animado.
  const [scopeTransition, setScopeTransition] = useState<'idle' | 'house-to-personal' | 'personal-to-house'>('idle')

  const handleScopeChange = (nextScope: 'house' | 'personal') => {
    if (nextScope === activeScope) return
    setScopeTransition(nextScope === 'personal' ? 'house-to-personal' : 'personal-to-house')
    setActiveScope(nextScope)
  }

  useEffect(() => {
    if (scopeTransition === 'idle') return
    const timer = setTimeout(() => setScopeTransition('idle'), 300)
    return () => clearTimeout(timer)
  }, [scopeTransition])

  // O bloco focado pode não existir no escopo escolhido (ex.: Balança por Membro no Pessoal)
  useEffect(() => {
    setFocusedBlock(null)
  }, [activeScope])

  useEffect(() => {
    if (!userId || !householdId || !syncReady) {
      stopSync()
      return
    }
    return startSync(userId, householdId, activeScope, (message) =>
      useExpenseStore.getState().addToast(message, 'error')
    )
  }, [userId, householdId, activeScope, syncReady])

  const expenses = useExpenseStore((s) => s.expenses)
  const filters = useExpenseStore((s) => s.filters)
  const setFilter = useExpenseStore((s) => s.setFilter)
  const cards = useExpenseStore((s) => s.cards)
  const banks = useExpenseStore((s) => s.banks)
  const dashboardOrder = useExpenseStore((s) => s.dashboardOrder)
  const setDashboardOrder = useExpenseStore((s) => s.setDashboardOrder)

  // Calcula resumo por cartão para o mês selecionado
  const cardSummaries = useMemo(() => {
    const isAllMonths = !filters.month || filters.month === 'all'
    const currentMonth = isAllMonths ? null : filters.month
    
    return cards ? cards.map(card => {
      const cardExpenses = expenses.filter(e => 
        e.cardId === card.id && 
        (currentMonth === null || e.date.startsWith(currentMonth))
      )
      
      const totalSpent = cardExpenses.reduce((sum, e) => sum + e.amount, 0)
      const fixedCount = cardExpenses.filter(e => e.isRecurring).length
      
      return {
        ...card,
        totalSpent,
        fixedCount,
        transactionCount: cardExpenses.length
      }
    }) : []
  }, [expenses, filters.month, cards])

  // Divisão das receitas do mês por banco
  const bankSummaries = useMemo(
    () => getBankSummary(banks, expenses, filters.month || 'all'),
    [banks, expenses, filters.month]
  )

  const currentCalendarMonth = new Date().toISOString().slice(0, 7)
  const shiftSelectedMonth = (delta: -1 | 1) => {
    const base = filters.month === 'all' ? currentCalendarMonth : filters.month
    const [year, month] = base.split('-').map(Number)
    const next = new Date(year, month - 1 + delta, 1)
    const nextKey = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`
    setFilter('month', nextKey)
  }

  const monthFilterLabel =
    filters.month === 'all'
      ? 'Todos os meses'
      : new Date(`${filters.month}-01T12:00:00`).toLocaleDateString('pt-BR', {
          month: 'short',
          year: 'numeric',
        })

  // Early returns depois de todos os hooks: as Regras dos Hooks exigem ordem estável
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface-muted">
        <div className="animate-pulse text-accent text-lg font-medium">Carregando...</div>
      </div>
    )
  }

  if (!user) {
    return (
      <Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-surface-muted" />}>
        <LoginScreen />
      </Suspense>
    )
  }

  if (resolvingHousehold && !householdId) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-2 bg-surface-muted">
        <div className="animate-pulse text-accent text-base font-medium">
          Preparando sua residência...
        </div>
      </div>
    )
  }

  return (
    <ErrorBoundary>
      {/* Skip-to-content: primeiro elemento focável da página */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:rounded-lg focus:bg-accent focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:outline-none focus:ring-2 focus:ring-white/50"
      >
        Pular para o conteúdo principal
      </a>

      <div className="flex h-screen w-full flex-col lg:flex-row bg-surface text-text-primary overflow-hidden font-body selection:bg-accent/20">

        {/* Barra superior mobile: menu + título + alternador rápido Casa/Pessoal */}
        <header className="lg:hidden flex flex-shrink-0 items-center justify-between gap-2 border-b border-border bg-surface px-3 py-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setIsNavOpen(true)}
              aria-label="Abrir menu"
              aria-expanded={isNavOpen}
              aria-controls="app-nav"
              className="-ml-1 rounded-xl p-2 text-text-secondary transition-colors hover:bg-surface-muted hover:text-accent"
            >
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
                <path d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            <div className="min-w-0">
              <span key={`mobile-title-${activeScope}`} className="block truncate text-sm font-semibold text-text-primary animate-scope-title-fade">
                {activeScope === 'house' ? 'Home Finance' : 'Personal Finance'}
              </span>
              {activeScope === 'house' && joinedHouseName && (
                <span className="block truncate text-[10px] text-text-tertiary leading-none">
                  {joinedHouseName}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center rounded-xl bg-surface-muted p-0.5 border border-border/60 shrink-0">
            {([
              { id: 'house' as const, label: 'Casa' },
              { id: 'personal' as const, label: 'Pessoal' },
            ]).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleScopeChange(opt.id)}
                aria-pressed={activeScope === opt.id}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all ${
                  activeScope === opt.id
                    ? 'bg-surface text-accent shadow-sm font-semibold'
                    : 'text-text-tertiary hover:text-text-secondary'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </header>

        {isNavOpen && (
          <button
            type="button"
            aria-label="Fechar menu"
            onClick={() => setIsNavOpen(false)}
            className="lg:hidden fixed inset-0 z-30 bg-text-primary/40 backdrop-blur-[2px]"
          />
        )}

        {/* Menu Lateral */}
        <aside
          id="app-nav"
          className={`fixed inset-y-0 left-0 z-40 w-80 max-w-[85vw] border-r border-border bg-surface flex flex-col transition-transform duration-300 lg:static lg:z-10 lg:flex-shrink-0 lg:translate-x-0 ${
            isNavOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          {/* Header Compacto: libera espaço vertical para os dados e navegação */}
          <header className="relative px-4 py-3 border-b border-border flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              {/* Ilustração Narrativa compacta - troca com o escopo (Casa / Pessoal) */}
              <div
                key={`illu-${activeScope}`}
                className={`shrink-0 relative w-11 h-11 rounded-xl bg-surface-muted border border-border/60 p-1 flex items-center justify-center ${
                  scopeTransition === 'house-to-personal'
                    ? 'animate-scope-illu-enter-right'
                    : scopeTransition === 'personal-to-house'
                      ? 'animate-scope-illu-enter-left'
                      : ''
                }`}
              >
                {activeScope === 'house' ? (
                <svg viewBox="0 0 100 100" className="w-full h-full drop-shadow-sm" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                  {/* Base/Gramado Suave */}
	                  <ellipse cx="50" cy="88" rx="42" ry="6" fill="#d1fae5" />
                  
                  {/* Vegetação Traseira */}
	                  <circle cx="20" cy="75" r="8" fill="#34d399" />
	                  <circle cx="80" cy="75" r="8" fill="#34d399" />
	                  <circle cx="25" cy="70" r="6" fill="#6ee7b7" />
	                  <circle cx="75" cy="70" r="6" fill="#6ee7b7" />

                  {/* Corpo da Casa - Amarelo Mostarda Quente (ESTÁTICO) */}
	                  <rect x="25" y="45" width="50" height="40" rx="2" fill="#fbbf24" />
                  
                  {/* Telhado - Laranja Terracota Sólido */}
	                  <path d="M20 48L50 22L80 48H20Z" fill="#f97316" stroke="#ea580c" strokeWidth="2" strokeLinejoin="round" />
                  
                  {/* Interior da Porta (Escuro) */}
	                  <rect x="42" y="60" width="16" height="25" fill="#1e293b" />

                  {/* Luz Interior Animada (acende quando porta abre) */}
	                  <rect x="42" y="60" width="16" height="25" fill="#fef3c7" className="animate-light-on opacity-0" />

                  {/* Porta Animada (abre para a esquerda) */}
                  <g className="animate-door-open" style={{ transformOrigin: '42px 72px' }}>
	                    <path d="M42 85V62C42 60.8954 42.8954 60 44 60H56C57.1046 60 58 60.8954 58 62V85H42Z" fill="#475569" />
	                    <circle cx="54" cy="73" r="1.5" fill="#f59e0b" />
                  </g>
                  
                  {/* Janela Esquerda - Azul Céu com Divisória */}
	                  <rect x="30" y="52" width="10" height="10" rx="1" fill="#bae6fd" stroke="#ffffff" strokeWidth="1.5" />
	                  <line x1="35" y1="52" x2="35" y2="62" stroke="#ffffff" strokeWidth="1.5" />
	                  <line x1="30" y1="57" x2="40" y2="57" stroke="#ffffff" strokeWidth="1.5" />
                  
                  {/* Janela Direita - Azul Céu com Divisória */}
	                  <rect x="60" y="52" width="10" height="10" rx="1" fill="#bae6fd" stroke="#ffffff" strokeWidth="1.5" />
	                  <line x1="65" y1="52" x2="65" y2="62" stroke="#ffffff" strokeWidth="1.5" />
	                  <line x1="60" y1="57" x2="70" y2="57" stroke="#ffffff" strokeWidth="1.5" />

                  {/* Chaminé Minimalista */}
	                  <rect x="62" y="28" width="6" height="12" rx="1" fill="#f97316" />
                  
                  {/* Fumaça Intensificada (aparece após luz acender) */}
                  <g className="animate-smoke-strong opacity-0">
	                    <circle cx="65" cy="22" r="3" fill="#94a3b8" />
	                    <circle cx="68" cy="15" r="4" fill="#94a3b8" />
	                    <circle cx="64" cy="8" r="5" fill="#94a3b8" />
	                    <circle cx="67" cy="2" r="3.5" fill="#94a3b8" />
                  </g>

                  {/* Família e Cachorro Entrando */}
                  <g className="animate-family-enter">
                    {/* Adulto 1 */}
	                    <circle cx="10" cy="72" r="3" fill="#475569" />
	                    <rect x="8" y="75" width="4" height="10" rx="2" fill="#475569" />
	                    {/* Criança */}
	                    <circle cx="18" cy="76" r="2.5" fill="#64748b" />
	                    <rect x="16.5" y="78.5" width="3" height="7" rx="1.5" fill="#64748b" />
	                    {/* Cachorro */}
	                    <ellipse cx="26" cy="82" rx="4" ry="2.5" fill="#f59e0b" />
	                    <circle cx="29" cy="80" r="2" fill="#f59e0b" />
                  </g>
                </svg>
                ) : (
                <svg viewBox="0 0 100 100" className="w-full h-full drop-shadow-sm animate-personal-pop" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                  {/* Base/Chão Suave */}
                  <ellipse cx="50" cy="88" rx="42" ry="6" fill="#dbeafe" />

                  {/* Boneco segurando dinheiro */}
                  <g className="animate-person-bounce" style={{ transformOrigin: '35px 65px' }}>
                    {/* Cabelo */}
                    <path d="M26 36 Q28 26 35 25 Q42 26 44 36 L44 38 Q42 30 35 29 Q28 30 26 38 Z" fill="#3d2b1f" />
                    {/* Cabeça (pele) */}
                    <circle cx="35" cy="38" r="9" fill="#d4a574" />
                    {/* Sorriso */}
                    <path d="M31 42 Q35 46 39 42" stroke="#8b5e3c" strokeWidth="1.5" strokeLinecap="round" fill="none" />
                    {/* Olhos */}
                    <circle cx="32" cy="36" r="1.3" fill="#1e293b" />
                    <circle cx="38" cy="36" r="1.3" fill="#1e293b" />
                    <circle cx="32.4" cy="35.6" r="0.4" fill="#fff" />
                    <circle cx="38.4" cy="35.6" r="0.4" fill="#fff" />
                    {/* Corpo / Camisa azul */}
                    <rect x="27" y="49" width="16" height="22" rx="7" fill="#3b82f6" />
                    {/* Braço esquerdo (pele, segurando nota) */}
                    <path d="M27 55 L16 50" stroke="#d4a574" strokeWidth="3.5" strokeLinecap="round" />
                    {/* Nota de dinheiro na mão */}
                    <rect x="8" y="44" width="12" height="8" rx="1.5" fill="#34d399" />
                    <text x="14" y="50" textAnchor="middle" fontSize="5" fill="#fff" fontWeight="bold">$</text>
                    {/* Braço direito (pele, apontando pro cofre) */}
                    <path d="M43 55 L54 58" stroke="#d4a574" strokeWidth="3.5" strokeLinecap="round" />
                    {/* Pernas / Calça */}
                    <rect x="30" y="69" width="4" height="12" rx="2" fill="#1e3a5f" />
                    <rect x="37" y="69" width="4" height="12" rx="2" fill="#1e3a5f" />
                  </g>

                  {/* Porquinho-cofre VERDE */}
                  <g className="animate-piggy-wiggle" style={{ transformOrigin: '72px 76px' }}>
                    {/* Corpo */}
                    <ellipse cx="72" cy="76" rx="14" ry="10" fill="#34d399" />
                    {/* Orelhas */}
                    <path d="M64 68 L66 62 L69 67 Z" fill="#047857" />
                    <path d="M76 67 L79 62 L81 68 Z" fill="#047857" />
                    {/* Focinho */}
                    <ellipse cx="62" cy="76" rx="4" ry="3" fill="#047857" />
                    <circle cx="60.5" cy="75.5" r="0.8" fill="#065f46" />
                    <circle cx="63.5" cy="75.5" r="0.8" fill="#065f46" />
                    {/* Olho */}
                    <circle cx="67" cy="72" r="1.5" fill="#1e293b" />
                    <circle cx="67.5" cy="71.5" r="0.5" fill="#fff" />
                    {/* Fenda da moeda */}
                    <rect x="69" y="66" width="8" height="2.5" rx="1.25" fill="#065f46" />
                    {/* Perninhas */}
                    <rect x="64" y="84" width="3.5" height="4" rx="1.5" fill="#047857" />
                    <rect x="76" y="84" width="3.5" height="4" rx="1.5" fill="#047857" />
                    {/* Rabinho enrolado */}
                    <path d="M86 74 Q89 72 88 76 Q87 79 85 78" stroke="#047857" strokeWidth="2" strokeLinecap="round" fill="none" />
                  </g>

                  {/* Moeda caindo no cofre */}
                  <g className="animate-coin-drop">
                    <circle cx="73" cy="58" r="4" fill="#fbbf24" />
                    <text x="73" y="60.5" textAnchor="middle" fontSize="4.5" fill="#92400e" fontWeight="bold">$</text>
                  </g>

                  {/* Segunda moeda flutuando */}
                  <circle cx="58" cy="52" r="3" fill="#fcd34d" className="animate-money-float" />

                  {/* Sparkles ao redor do dinheiro */}
                  <g className="animate-sparkle-1">
                    <path d="M20 42 L20 36 M17 39 L23 39" stroke="#fbbf24" strokeWidth="1.5" strokeLinecap="round" />
                  </g>
                  <g className="animate-sparkle-2">
                    <path d="M82 62 L82 56 M79 59 L85 59" stroke="#fbbf24" strokeWidth="1.5" strokeLinecap="round" />
                  </g>
                  <g className="animate-sparkle-3">
                    <path d="M50 30 L50 24 M47 27 L53 27" stroke="#fcd34d" strokeWidth="1.5" strokeLinecap="round" />
                  </g>
                </svg>
                )}
              </div>
              <div className="min-w-0">
                <h1 key={`sidebar-title-${activeScope}`} className="font-display text-base font-semibold leading-tight tracking-tight text-text-primary truncate animate-scope-title-fade">
                  {activeScope === 'house' ? 'Home Finance' : 'Personal Finance'}
                </h1>
                <p key={`sidebar-subtitle-${activeScope}`} className="text-[11px] leading-snug text-text-tertiary truncate animate-scope-title-fade">
                  {activeScope === 'house'
                    ? joinedHouseName || 'Controle Doméstico'
                    : 'Suas Finanças Pessoais'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => { void signOut() }}
                title="Sair da conta"
                aria-label="Sair"
                className="flex items-center gap-1 rounded-xl px-2 py-1.5 text-xs font-medium text-text-tertiary transition-colors hover:bg-surface-muted hover:text-accent"
              >
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                </svg>
                <span className="hidden lg:inline">Sair</span>
              </button>
              <button
                type="button"
                onClick={() => setIsNavOpen(false)}
                aria-label="Fechar menu"
                className="lg:hidden rounded-xl p-1.5 text-text-tertiary transition-colors hover:bg-surface-muted hover:text-text-primary"
              >
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>
          </header>

          {/* Troca de escopo: os dados da casa ou só os meus */}
          <div className="px-4 py-2.5 border-b border-border">
            <div className="flex gap-1 rounded-xl bg-surface-muted p-1">
              {([
                { id: 'house' as const, label: 'Casa', icon: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6' },
                { id: 'personal' as const, label: 'Pessoal', icon: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z' },
              ]).map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => handleScopeChange(option.id)}
                  aria-pressed={activeScope === option.id}
                  className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg py-2 text-[13px] font-medium transition-[color,background-color,box-shadow,transform] duration-200 ${
                    activeScope === option.id
                      ? 'bg-surface text-accent shadow-sm font-semibold'
                      : 'text-text-tertiary hover:text-text-secondary'
                  } ${
                    scopeTransition === 'personal-to-house' && option.id === 'house'
                      ? 'animate-flip-in-left'
                      : scopeTransition === 'house-to-personal' && option.id === 'personal'
                        ? 'animate-flip-in-right'
                        : ''
                  }`}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d={option.icon} />
                  </svg>
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          {/* Abas de Navegação Lateral: 4 domínios principais sem duplicação */}
          <nav className="px-3 py-2 border-b border-border flex gap-1 bg-surface/50" aria-label="Navegação principal">
            {[
              { id: 'overview' as const, label: 'Geral', icon: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6' },
              { id: 'fixed' as const, label: 'Fixas', icon: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z' },
              { id: 'cards' as const, label: 'Cartões', icon: 'M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z' },
              { id: 'banks' as const, label: 'Bancos', icon: 'M3 21h18M4 10h16M5 10V21M19 10V21M9 10V21M15 10V21M12 3L3 8h18L12 3z' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveView(tab.id);
                  setIsNavOpen(false);
                  setSelectedCardIds([]); // Aba Cartões sempre abre na galeria
                  setCardsPanelMode('gallery');
                }}
                className={`flex-1 flex flex-col items-center justify-center gap-0.5 py-2 rounded-xl text-[11px] font-medium transition-all ${
                  activeView === tab.id
                    ? 'bg-accent text-white shadow-sm font-semibold'
                    : 'text-text-tertiary hover:bg-surface-hover hover:text-text-secondary'
                }`}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d={tab.icon} />
                </svg>
                {tab.label}
              </button>
            ))}
          </nav>

          {/* Conteúdo da Sidebar conforme Aba Ativa */}
          <div
            key={`sidebar-${activeScope}`}
            className={`flex-1 overflow-y-auto hud-scroll p-3 space-y-3 ${
              scopeTransition === 'house-to-personal'
                ? 'animate-scope-enter-right'
                : scopeTransition === 'personal-to-house'
                  ? 'animate-scope-enter-left'
                  : ''
            }`}
          >
            {/* Visão de Despesas Fixas */}
            {activeView === 'fixed' && (
              <FixedPaymentCalendar />
            )}

            {/* Aba Cartões: painel compacto na sidebar (galeria fica na área principal) */}
            {activeView === 'cards' && (
              <SidebarCardsSummary
                cards={cardSummaries}
                selectedCardIds={selectedCardIds}
                onToggle={(id) => {
                  setSelectedCardIds((prev) =>
                    prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
                  )
                  setCardsPanelMode('gallery')
                  setIsNavOpen(false)
                }}
                onOpenCard={(id) => {
                  setSelectedCardIds([id])
                  setCardsPanelMode('detail')
                  setFilter('cardId', id)
                  setIsNavOpen(false)
                }}
                onCompare={() => {
                  if (selectedCardIds.length >= 2) setCardsPanelMode('compare')
                  setIsNavOpen(false)
                }}
                onShowGallery={() => {
                  setSelectedCardIds([])
                  setCardsPanelMode('gallery')
                  setFilter('cardId', 'all')
                  setIsNavOpen(false)
                }}
                onManage={() => setIsCardManagerOpen(true)}
              />
            )}

            {/* Aba Bancos: lista de contas + resumo na sidebar */}
            {activeView === 'banks' && (
              <>
                <BankIncomeList
                  banks={banks}
                  summaries={bankSummaries}
                  onManage={() => setIsBankManagerOpen(true)}
                />
              </>
            )}

            {/* Visão Geral (filtro padrão) */}
            {activeView === 'overview' && (
              <>
                {/* Resumo do mês: saldo, fixas, cartões + sobra */}
                <SidebarFinancialSummary
                  fixedTotal={getFixedExpensesTotal(expenses, filters.month !== 'all' ? new Date(`${filters.month}-01T12:00:00`) : new Date())}
                  fixedCount={expenses.filter((e) => e.isRecurring && e.type !== 'income').length}
                  cardsTotal={cardSummaries.reduce((s, c) => s + c.totalSpent, 0)}
                  cardsCount={cardSummaries.length}
                  bankBalance={bankSummaries.reduce((s, b) => s + b.balance, 0)}
                  variableTotal={expenses
                    .filter((e) => e.type !== 'income' && !e.isRecurring && e.cardId === 'cash' && (filters.month === 'all' || e.date.startsWith(filters.month)))
                    .reduce((s, e) => s + e.amount, 0)}
                  monthKey={filters.month}
                />

                {/* Bancos: divisão das receitas — atalho para aba Bancos */}
                <BankIncomeList
                  banks={banks}
                  summaries={bankSummaries}
                  onManage={() => setActiveView('banks')}
                />
              </>
            )}
          </div>

          {/* Ações da Sidebar */}
          <div className="p-3 border-t border-border/70 bg-surface space-y-2">
            <button
              onClick={() => setIsModalOpen(true)}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-accent text-white font-semibold text-[13px] hover:bg-accent-hover active:scale-[0.98] transition-all shadow-md shadow-accent/20"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
              </svg>
              Registrar Transação
            </button>
            
            {/* Configurações da conta e da casa (no Pessoal não há Membros; edita-se o próprio Avatar/Perfil usado na Casa) */}
            <div className="grid grid-cols-2 gap-1.5">
              {[
                ...(activeScope === 'house'
                  ? [
                      {
                        key: 'members',
                        label: 'Membros',
                        hint: 'Gerenciar membros da casa',
                        onClick: () => setIsMemberManagerOpen(true),
                        path: 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z',
                      },
                    ]
                  : [
                      {
                        key: 'avatar',
                        label: 'Meu Avatar',
                        hint: 'Escolher seu avatar e cor (usado também na Casa)',
                        onClick: () => setIsProfileOpen(true),
                        path: 'M12 12a5 5 0 100-10 5 5 0 000 10zm0 2c-4.418 0-8 2.239-8 5v1h16v-1c0-2.761-3.582-5-8-5z',
                      },
                    ]),
                {
                  key: 'categories',
                  label: 'Categorias',
                  hint: 'Gerenciar categorias e ícones',
                  onClick: () => setIsCategoryModalOpen(true),
                  path: 'M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z',
                },
                {
                  key: 'household',
                  label: 'Casa',
                  hint: 'Gerenciar a casa e quem tem acesso',
                  onClick: () => setIsHouseholdOpen(true),
                  path: 'M3 9.5L12 3l9 6.5V21a1 1 0 01-1 1h-5v-7H9v7H4a1 1 0 01-1-1V9.5z',
                },
                {
                  key: 'profile',
                  label: 'Perfil',
                  hint: 'Editar seus dados, e-mail e senha',
                  onClick: () => setIsProfileOpen(true),
                  path: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z',
                },
              ].map((item) => (
                <button
                  key={item.key}
                  onClick={item.onClick}
                  title={item.hint}
                  aria-label={item.hint}
                  className="group relative flex items-center gap-2 px-2.5 py-2 rounded-xl bg-surface-muted text-text-tertiary hover:text-accent hover:bg-accent/8 border border-transparent hover:border-accent/20 transition-all duration-200 active:scale-[0.97]"
                >
                  <svg className="w-3.5 h-3.5 shrink-0 transition-transform duration-200 group-hover:scale-110" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d={item.path} />
                  </svg>
                  <span className="text-xs font-medium">{item.label}</span>
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* Conteúdo Principal */}
        <main id="main-content" tabIndex={-1} className="flex-1 min-h-0 overflow-y-auto hud-scroll bg-surface-muted outline-none pb-24 lg:pb-8">
          <div
            key={`content-${activeScope}`}
            className={`min-h-full ${
              scopeTransition === 'house-to-personal'
                ? 'animate-scope-enter-right'
                : scopeTransition === 'personal-to-house'
                  ? 'animate-scope-enter-left'
                  : ''
            }`}
          >
          {/* Renderização Condicional: Galeria / Comparativo / Dashboard do Cartão, Despesas Fixas ou Visão Geral */}
          {activeView === 'cards' ? (
            cardsPanelMode === 'compare' && selectedCardIds.length >= 2 ? (
              <div className="max-w-5xl mx-auto px-4 py-6 sm:px-10 sm:py-8">
                <CardComparison
                  summaries={cardSummaries.filter((c) => selectedCardIds.includes(c.id))}
                  onBack={() => {
                    setCardsPanelMode('gallery')
                    setSelectedCardIds([])
                  }}
                />
              </div>
            ) : cardsPanelMode === 'detail' && selectedCardIds.length === 1 ? (
              <div className="max-w-5xl mx-auto px-4 py-6 sm:px-10 sm:py-8">
                <Suspense fallback={<div className="flex items-center justify-center py-20"><div className="animate-pulse text-accent text-sm font-medium">Carregando dashboard...</div></div>}>
                  <CardDashboard
                    card={cards?.find(c => c.id === selectedCardIds[0]) ?? DEFAULT_CARDS[0]}
                    onEdit={(c) => {
                      setEditingCardInModal(c)
                      setIsCardManagerOpen(true)
                    }}
                    onBack={() => {
                      setCardsPanelMode('gallery')
                      setSelectedCardIds([])
                    }}
                  />
                </Suspense>
              </div>
            ) : (
              <div className="max-w-5xl mx-auto px-4 py-6 sm:px-10 sm:py-8">
                <CreditCardList
                  cards={cardSummaries}
                  selectedCardIds={selectedCardIds}
                  onToggle={(id) => {
                    setSelectedCardIds((prev) =>
                      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
                    )
                    setCardsPanelMode('gallery')
                  }}
                  onOpenCard={(id) => {
                    setSelectedCardIds([id])
                    setCardsPanelMode('detail')
                    setFilter('cardId', id)
                  }}
                  onCompare={() => {
                    if (selectedCardIds.length >= 2) setCardsPanelMode('compare')
                  }}
                  onShowAll={() => {
                    setSelectedCardIds([])
                    setCardsPanelMode('gallery')
                    setFilter('cardId', 'all')
                  }}
                  onManage={() => setIsCardManagerOpen(true)}
                />
              </div>
            )
          ) : cardsPanelMode === 'detail' && selectedCardIds.length === 1 ? (
            <div className="max-w-5xl mx-auto px-4 py-6 sm:px-10 sm:py-8">
              <Suspense fallback={<div className="flex items-center justify-center py-20"><div className="animate-pulse text-accent text-sm font-medium">Carregando dashboard...</div></div>}>
                <CardDashboard
                  card={cards?.find(c => c.id === selectedCardIds[0]) ?? DEFAULT_CARDS[0]}
                  onEdit={(c) => {
                    setEditingCardInModal(c)
                    setIsCardManagerOpen(true)
                  }}
                  onBack={() => {
                    setCardsPanelMode('gallery')
                    setSelectedCardIds([])
                  }}
                />
              </Suspense>
            </div>
          ) : activeView === 'fixed' ? (
            <div className="max-w-5xl mx-auto px-4 py-6 sm:px-10 sm:py-8">
              <FixedExpensesView />
            </div>
          ) : activeView === 'banks' ? (
            <div className="max-w-5xl mx-auto px-4 py-6 sm:px-10 sm:py-8">
              <BankOverview
                onManage={() => setIsBankManagerOpen(true)}
                onOpenCard={(cardId) => {
                  setActiveView('cards')
                  setSelectedCardIds([cardId])
                  setCardsPanelMode('detail')
                  setFilter('cardId', cardId)
                }}
              />
            </div>
          ) : (
          <div className="max-w-5xl xl:max-w-7xl mx-auto px-4 py-6 sm:px-10 sm:py-8 space-y-8">
            
            {/* Header da Página com filtro de mês global e atalho de ação */}
            <header className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2.5">
                  <h2 className="text-2xl font-semibold text-text-primary tracking-tight">
                    Visão Geral
                  </h2>
                  <span className="inline-flex items-center rounded-full border border-border bg-surface px-2.5 py-0.5 text-[11px] font-medium text-text-secondary">
                    {activeScope === 'house' ? (joinedHouseName || 'Casa compartilhada') : 'Espaço pessoal'}
                  </span>
                </div>
                <p className="text-text-secondary text-sm">
                  Projeções e controle financeiro consolidado.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Seletor de Mês Global */}
                <div className="inline-flex items-center rounded-xl border border-border bg-surface p-1 shadow-xs">
                  <button
                    type="button"
                    onClick={() => shiftSelectedMonth(-1)}
                    aria-label="Mês anterior"
                    title="Mês anterior"
                    className="rounded-lg p-1.5 text-text-secondary hover:bg-surface-hover hover:text-text-primary transition-colors"
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilter('month', filters.month === 'all' ? currentCalendarMonth : 'all')}
                    title={filters.month === 'all' ? 'Filtrar pelo mês atual' : 'Mostrar todos os meses'}
                    className="px-2.5 py-1 text-xs font-semibold capitalize text-text-primary hover:text-accent transition-colors tabular-nums"
                  >
                    {monthFilterLabel}
                  </button>
                  <button
                    type="button"
                    onClick={() => shiftSelectedMonth(1)}
                    aria-label="Próximo mês"
                    title="Próximo mês"
                    className="rounded-lg p-1.5 text-text-secondary hover:bg-surface-hover hover:text-text-primary transition-colors"
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                    </svg>
                  </button>
                </div>

                {filters.month !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setFilter('month', 'all')}
                    className="rounded-xl border border-border bg-surface px-2.5 py-2 text-xs font-medium text-text-secondary hover:border-accent/40 hover:text-accent transition-colors"
                  >
                    Ver todos
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setIsModalOpen(true)}
                  className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-accent px-3.5 py-2 text-xs font-semibold text-white shadow-sm shadow-accent/20 hover:bg-accent-hover active:scale-[0.98] transition-all"
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                  </svg>
                  Registrar
                </button>
              </div>
            </header>

            {/* Resumo Financeiro (Fluxo de Caixa) */}
            <FinancialSummary />

            {/* Blocos da visão geral: Bento Grid responsivo ou Modo Focado com informações conectadas */}
            {focusedBlock ? (
              <FocusedBlockView
                blockId={focusedBlock}
                activeScope={activeScope}
                onBack={() => setFocusedBlock(null)}
                onRegister={() => setIsModalOpen(true)}
                onSelectBlock={(id) => setFocusedBlock(id)}
              />
            ) : (
              <DashboardStack
                order={dashboardOrder}
                onReorder={setDashboardOrder}
	                onBlockClick={(id: string) => setFocusedBlock(id as DashboardBlockId)}
                blocks={{
                  insights: <SmartInsights />,
                  ...(activeScope === 'house' ? { members: <MemberBalance /> } : {}),
                  projections: (
                    <section className="card p-6">
                      <Suspense fallback={<div className="py-12 text-center text-xs text-text-tertiary">Carregando projeções...</div>}>
                        <Projections />
                      </Suspense>
                    </section>
                  ),
                  calendar: (
                    <section className="card p-6 h-full">
                      <FinancialCalendar />
                    </section>
                  ),
                  categoryChart: (
                    <Suspense fallback={<section className="card p-6 h-full py-12 text-center text-xs text-text-tertiary">Carregando gráfico...</section>}>
                      <CategoryChart />
                    </Suspense>
                  ),
                  goals: (
                    <section className="card p-6 h-full">
                      <SavingsGoals />
                    </section>
                  ),
                  budget: (
                    <section className="card p-6 space-y-5">
                      <BudgetAlerts />
                      <BudgetManager />
                    </section>
                  ),
                  installments: (
                    <section className="card p-6 h-full">
                      <InstallmentMap />
                    </section>
                  ),
                  transactions: (
                    <section className="card p-6 min-h-[400px]">
                      <div className="flex items-center justify-between mb-6">
                        <h3 className="text-sm font-semibold uppercase tracking-wider text-text-secondary">
                          Histórico de Transações
                        </h3>
                        <Suspense fallback={null}>
                          <ImportModal />
                        </Suspense>
                      </div>
                      <TransactionList />
                    </section>
                  ),
                }}
              />
            )}
</div>
          )}
          </div>
        </main>

        {/* Barra inferior fixa no mobile: acesso em 1 toque às abas e ao "+" de lançamento */}
        <nav
          aria-label="Navegação rápida mobile"
          className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-border bg-surface/95 backdrop-blur-md px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))]"
        >
          <div className="grid grid-cols-5 items-center gap-1">
            {[
              { id: 'overview' as const, label: 'Geral', icon: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6' },
              { id: 'fixed' as const, label: 'Fixas', icon: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveView(tab.id)
                  setSelectedCardIds([])
                  setCardsPanelMode('gallery')
                }}
                className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[10px] font-medium transition-colors ${
                  activeView === tab.id ? 'text-accent font-semibold' : 'text-text-tertiary hover:text-text-secondary'
                }`}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={activeView === tab.id ? 2.3 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d={tab.icon} />
                </svg>
                {tab.label}
              </button>
            ))}

            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              aria-label="Registrar transação"
              className="mx-auto flex h-11 w-11 -mt-4 items-center justify-center rounded-2xl bg-accent text-white shadow-lg shadow-accent/30 active:scale-95 transition-transform"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
              </svg>
            </button>

            {[
              { id: 'cards' as const, label: 'Cartões', icon: 'M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z' },
              { id: 'banks' as const, label: 'Bancos', icon: 'M3 21h18M4 10h16M5 10V21M19 10V21M9 10V21M15 10V21M12 3L3 8h18L12 3z' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveView(tab.id)
                  setSelectedCardIds([])
                  setCardsPanelMode('gallery')
                }}
                className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[10px] font-medium transition-colors ${
                  activeView === tab.id ? 'text-accent font-semibold' : 'text-text-tertiary hover:text-text-secondary'
                }`}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={activeView === tab.id ? 2.3 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d={tab.icon} />
                </svg>
                {tab.label}
              </button>
            ))}
          </div>
        </nav>
      </div>

      {/* Modais Animados — Suspense local evita tela branca ao abrir qualquer modal */}
      <Suspense fallback={null}>
        <TransactionModal
          isOpen={isModalOpen || editingId !== null}
          onClose={() => {
            setIsModalOpen(false)
            setEditingId(null)
          }}
        />

        <CategoryModal
          isOpen={isCategoryModalOpen}
          onClose={() => setIsCategoryModalOpen(false)}
        />

        <CardManagerModal
          isOpen={isCardManagerOpen}
          initialEditCard={editingCardInModal}
          onClose={() => {
            setIsCardManagerOpen(false)
            setEditingCardInModal(null)
          }}
        />

        <BankManagerModal
          isOpen={isBankManagerOpen}
          onClose={() => setIsBankManagerOpen(false)}
        />

        <MemberManager
          isOpen={isMemberManagerOpen && activeScope === 'house'}
          onClose={() => setIsMemberManagerOpen(false)}
        />

        <HouseholdManager
          isOpen={isHouseholdOpen}
          onHouseRenamed={(nextDisplayName) => setJoinedHouseName(nextDisplayName)}
          onClose={(nextHouseholdId) => {
            setIsHouseholdOpen(false)
            // `undefined` = só fechou o modal; nada muda.
            if (nextHouseholdId === undefined) return
            if (nextHouseholdId !== null && nextHouseholdId !== householdId) {
              // Trocar de casa troca o conjunto de dados: limpa o cache local para
              // o sync baixar o snapshot da casa nova em vez de empurrar o antigo.
              useExpenseStore.getState().resetForHousehold()
              setHouseholdId(nextHouseholdId)
              useExpenseStore.getState().setHouseholdId(nextHouseholdId)
              void fetchMyHousehold()
                .then((h) => {
                  if (h) {
                    setJoinedHouseName(formatHouseholdName(h))
                    setHouseholdInviteCode(h.invite_code)
                  }
                })
                .catch(() => {})
              return
            }
            if (nextHouseholdId === null) {
              // Saiu da casa: sem dados até criar uma ou entrar com um código.
              useExpenseStore.getState().resetForHousehold()
              setHouseholdId(null)
              setJoinedHouseName(null)
              setHouseholdInviteCode(null)
              useExpenseStore.getState().setHouseholdId(null)
              setIsHouseholdOpen(true)
            }
          }}
        />

        <ProfileManager
          isOpen={isProfileOpen}
          onClose={() => setIsProfileOpen(false)}
          onReplayTour={() => {
            setIsProfileOpen(false)
            setTourPreview(true)
            setTourOpen(true)
          }}
        />

        {tourOpen && (
          <OnboardingTour
            preview={tourPreview}
            displayName={user?.user_metadata?.display_name as string | undefined}
            householdName={joinedHouseName}
            inviteCode={householdInviteCode}
            householdId={householdId}
            invited={joinedViaInvite}
            onProfileSaved={(cleanName) => {
              if (!joinedViaInvite && (!joinedHouseName || joinedHouseName === 'Minha casa' || joinedHouseName.startsWith('Casa do '))) {
                setJoinedHouseName(`Casa do ${cleanName.split(' ')[0]}`)
              }
            }}
            onFinish={() => {
              setTourOpen(false)
              // Só a primeira vez grava a marca; rever pelo perfil não altera nada.
              if (!tourPreview) {
                void finishOnboarding()
                  .then(() => {
                    // Garante vínculo sem duplicar membro quando salvo na etapa inicial.
                    void autoAddMemberOnHousehold(householdId!).catch(() => {})
                  })
                  .catch(() => {})
              }
              setTourPreview(false)
            }}
          />
        )}
      </Suspense>

      <ToastContainer />
    </ErrorBoundary>
  )
}

import { lazy, Suspense, useMemo } from 'react'
import { ArrowLeft, ArrowUpRight, CalendarClock, Layers, Plus, Sparkles, TrendingUp, Users } from 'lucide-react'
import { useExpenseStore } from '../../store/useExpenseStore'
import {
  DASHBOARD_BLOCK_LABELS,
  formatBRL,
  generateProjections,
  getActiveInstallments,
  getCategorySpending,
  getFixedExpensesTotal,
  getInstallmentsByCard,
  getMonthEntries,
  getMonthlySummary,
  type DashboardBlockId,
  type Scope,
} from '../../utils/finance'
import { SmartInsights } from '../SmartInsights/SmartInsights'
import { MemberBalance } from '../MemberBalance/MemberBalance'
import { FinancialCalendar } from '../FinancialCalendar/FinancialCalendar'
import { SavingsGoals } from '../SavingsGoals/SavingsGoals'
import { BudgetAlerts } from '../BudgetAlerts/BudgetAlerts'
import { BudgetManager } from '../BudgetManager/BudgetManager'
import { InstallmentMap } from '../InstallmentMap/InstallmentMap'
import { TransactionList } from '../TransactionList/TransactionList'

const Projections = lazy(() => import('../Projections/Projections').then((m) => ({ default: m.Projections })))
const CategoryChart = lazy(() => import('../CategoryChart/CategoryChart').then((m) => ({ default: m.CategoryChart })))
const ImportModal = lazy(() => import('../ImportModal/ImportModal').then((m) => ({ default: m.ImportModal })))

interface FocusedBlockViewProps {
  blockId: DashboardBlockId
  activeScope: Scope
  onBack: () => void
  onRegister: () => void
  onSelectBlock: (id: DashboardBlockId) => void
}

function shiftMonth(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split('-').map(Number)
  const d = new Date(y, m - 1 + delta, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

function monthLabel(monthKey: string): string {
  return new Date(`${monthKey}-01T12:00:00`).toLocaleDateString('pt-BR', {
    month: 'short',
    year: 'numeric',
  })
}

export function FocusedBlockView({
  blockId,
  activeScope,
  onBack,
  onRegister,
  onSelectBlock,
}: FocusedBlockViewProps) {
  const expenses = useExpenseStore((s) => s.expenses)
  const filters = useExpenseStore((s) => s.filters)
  const budgets = useExpenseStore((s) => s.budgets)
  const categories = useExpenseStore((s) => s.categories)
  const members = useExpenseStore((s) => s.members)
  const goals = useExpenseStore((s) => s.goals)
  const goalOperations = useExpenseStore((s) => s.goalOperations)

  const currentMonth = filters.month !== 'all' ? filters.month : new Date().toISOString().slice(0, 7)
  const previousMonth = shiftMonth(currentMonth, -1)

  const summary = useMemo(() => getMonthlySummary(expenses, currentMonth), [expenses, currentMonth])
  const categorySpending = useMemo(
    () =>
      getCategorySpending(expenses, currentMonth, budgets, categories)
        .filter((c) => c.spent > 0)
        .sort((a, b) => b.spent - a.spent),
    [expenses, currentMonth, budgets, categories]
  )
  const prevCategoryMap = useMemo(() => {
    const list = getCategorySpending(expenses, previousMonth, budgets, categories)
    return new Map(list.map((c) => [c.category, c.spent]))
  }, [expenses, previousMonth, budgets, categories])

  const fixedItems = useMemo(
    () =>
      expenses
        .filter((e) => e.isRecurring && e.type !== 'income')
        .sort((a, b) => a.dueDay - b.dueDay),
    [expenses]
  )
  const fixedTotal = useMemo(
    () => getFixedExpensesTotal(expenses, new Date(`${currentMonth}-01T12:00:00`)),
    [expenses, currentMonth]
  )
  const installmentGroups = useMemo(() => getInstallmentsByCard(expenses), [expenses])
  const activeInstallments = useMemo(() => getActiveInstallments(expenses), [expenses])
  const projections = useMemo(() => generateProjections(expenses, 6), [expenses])

  const monthEntries = useMemo(() => getMonthEntries(expenses, currentMonth), [expenses, currentMonth])

  const memberBreakdown = useMemo(() => {
    const totalExpense = monthEntries
      .filter((e) => e.expense.type !== 'income')
      .reduce((s, e) => s + e.amount, 0)

    return members.map((m) => {
      const entries = monthEntries.filter((e) => e.expense.memberId === m.id)
      const spent = entries
        .filter((e) => e.expense.type !== 'income')
        .reduce((s, e) => s + e.amount, 0)
      const received = entries
        .filter((e) => e.expense.type === 'income')
        .reduce((s, e) => s + e.amount, 0)
      return {
        member: m,
        spent,
        received,
        share: totalExpense > 0 ? Math.round((spent / totalExpense) * 100) : 0,
        count: entries.length,
      }
    }).sort((a, b) => b.spent - a.spent)
  }, [members, monthEntries])

  const topCategory = categorySpending[0]
  const topCategoryExpenses = useMemo(() => {
    if (!topCategory) return []
    return monthEntries
      .filter((e) => e.expense.type !== 'income' && e.expense.category === topCategory.category)
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5)
  }, [monthEntries, topCategory])

  const goalOpsByMonth = useMemo(() => {
    const map = new Map<string, number>()
    for (const op of goalOperations) {
      map.set(op.month, (map.get(op.month) ?? 0) + op.amount)
    }
    return [...map.entries()]
      .sort((a, b) => b[0].localeCompare(a[0]))
      .slice(0, 6)
  }, [goalOperations])

  const quickNavLink = (id: DashboardBlockId, label: string) => (
    <button
      type="button"
      onClick={() => onSelectBlock(id)}
      className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent hover:text-accent-hover transition-colors"
    >
      {label}
      <ArrowUpRight size={12} />
    </button>
  )

  const renderPrimary = () => {
    switch (blockId) {
      case 'insights':
        return <SmartInsights />
      case 'members':
        return activeScope === 'house' ? <MemberBalance /> : null
      case 'projections':
        return <Projections />
      case 'calendar':
        return <FinancialCalendar />
      case 'categoryChart':
        return <CategoryChart />
      case 'goals':
        return <SavingsGoals />
      case 'budget':
        return (
          <div className="space-y-6">
            <BudgetAlerts />
            <BudgetManager />
          </div>
        )
      case 'installments':
        return <InstallmentMap />
      case 'transactions':
        return (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-text-secondary">
                Histórico de Transações
              </h3>
              <ImportModal />
            </div>
            <TransactionList />
          </div>
        )
    }
  }

  const renderConnectedPanel = () => {
    if (blockId === 'insights') {
      return (
        <div className="space-y-4">
          <div className="card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                Categorias mais pesadas ({monthLabel(currentMonth)})
              </h4>
              {quickNavLink('budget', 'Ajustar orçamentos')}
            </div>
            {categorySpending.length === 0 ? (
              <p className="text-xs text-text-tertiary">Sem despesas no período.</p>
            ) : (
              <div className="space-y-2.5">
                {categorySpending.slice(0, 5).map((cat) => (
                  <div key={cat.category} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-text-primary truncate">{cat.category}</span>
                      <span className="font-semibold tabular-nums text-text-primary">{formatBRL(cat.spent)}</span>
                    </div>
                    {cat.limit > 0 && (
                      <div className="h-1.5 w-full rounded-full bg-surface-muted overflow-hidden">
                        <div
                          className={`h-full rounded-full ${cat.over ? 'bg-danger' : 'bg-accent'}`}
                          style={{ width: `${Math.min(100, cat.percentage)}%` }}
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card p-5">
            <BudgetAlerts />
          </div>
        </div>
      )
    }

    if (blockId === 'members') {
      const recentMemberTx = monthEntries
        .filter((e) => Boolean(e.expense.memberId))
        .slice(0, 6)

      return (
        <div className="space-y-4">
          <div className="card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-text-secondary flex items-center gap-1.5">
                <Users size={13} className="text-accent" /> Divisão em {monthLabel(currentMonth)}
              </h4>
              {quickNavLink('transactions', 'Ver extrato')}
            </div>
            <div className="space-y-2">
              {memberBreakdown.map(({ member, spent, received, share, count }) => (
                <div key={member.id} className="rounded-xl border border-border/80 bg-surface-muted/40 p-3 space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-text-primary">{member.name}</span>
                    <span className="text-[11px] font-medium text-text-tertiary tabular-nums">
                      {count} lanç. · {share}% dos gastos
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] tabular-nums">
                    <span className="text-success">Recebeu: {formatBRL(received)}</span>
                    <span className="text-danger">Pagou: {formatBRL(spent)}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {recentMemberTx.length > 0 && (
            <div className="card p-5 space-y-2.5">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                Últimos lançamentos atribuídos
              </h4>
              <ul className="space-y-2">
                {recentMemberTx.map(({ expense, amount }) => {
                  const who = members.find((m) => m.id === expense.memberId)
                  return (
                    <li key={expense.id} className="flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-medium text-text-primary truncate">{expense.description}</p>
                        <p className="text-[10px] text-text-tertiary">{who?.name ?? 'Membro'} · {expense.category}</p>
                      </div>
                      <span className={`font-semibold tabular-nums shrink-0 ${expense.type === 'income' ? 'text-success' : 'text-text-primary'}`}>
                        {formatBRL(amount)}
                      </span>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
        </div>
      )
    }

    if (blockId === 'projections') {
      const remainingDebt = installmentGroups.reduce((s, g) => s + g.remainingCents, 0)
      const monthlyInstallments = installmentGroups.reduce((s, g) => s + g.monthlyCents, 0)
      return (
        <div className="space-y-4">
          <div className="card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-text-secondary flex items-center gap-1.5">
                <Layers size={13} className="text-accent" /> O que compõe a projeção
              </h4>
              {quickNavLink('installments', 'Ver parcelas')}
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-border bg-surface-muted/40 p-3">
                <span className="text-[10px] uppercase text-text-tertiary block">Fixas / mês</span>
                <span className="text-base font-bold text-text-primary tabular-nums">{formatBRL(fixedTotal)}</span>
              </div>
              <div className="rounded-xl border border-border bg-surface-muted/40 p-3">
                <span className="text-[10px] uppercase text-text-tertiary block">Parcelas / mês</span>
                <span className="text-base font-bold text-accent tabular-nums">{formatBRL(monthlyInstallments)}</span>
              </div>
            </div>
            <p className="text-[11px] text-text-tertiary tabular-nums">
              Total em compras parceladas ainda a pagar: <strong className="text-text-primary">{formatBRL(remainingDebt)}</strong>
            </p>
          </div>

          <div className="card p-5 space-y-2.5">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
              Próximos meses (Receita × Despesa)
            </h4>
            <div className="space-y-2">
              {projections.slice(0, 4).map((p) => {
                const net = p.income - p.total
                return (
                  <div key={p.month} className="flex items-center justify-between rounded-xl border border-border/70 px-3 py-2 text-xs tabular-nums">
                    <span className="font-medium text-text-primary capitalize">{p.label}</span>
                    <div className="text-right">
                      <span className="text-text-secondary">{formatBRL(p.total)} saídas</span>
                      <span className={`ml-2 font-semibold ${net >= 0 ? 'text-success' : 'text-danger'}`}>
                        ({net >= 0 ? '+' : ''}{formatBRL(net)})
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )
    }

    if (blockId === 'calendar') {
      const paidFixed = fixedItems.filter((e) => e.isPaid).length
      return (
        <div className="space-y-4">
          <div className="card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-text-secondary flex items-center gap-1.5">
                <CalendarClock size={13} className="text-accent" /> Contas fixas no mês
              </h4>
              <span className="text-[11px] font-semibold text-text-secondary tabular-nums">
                {paidFixed}/{fixedItems.length} pagas
              </span>
            </div>
            {fixedItems.length === 0 ? (
              <p className="text-xs text-text-tertiary">Nenhuma conta fixa cadastrada.</p>
            ) : (
              <ul className="space-y-2">
                {fixedItems.slice(0, 7).map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-2 rounded-xl border border-border/70 px-3 py-2 text-xs">
                    <div className="min-w-0">
                      <p className={`font-medium truncate ${item.isPaid ? 'line-through text-text-tertiary' : 'text-text-primary'}`}>
                        Dia {item.dueDay} · {item.description}
                      </p>
                      <p className="text-[10px] text-text-tertiary">{item.category}</p>
                    </div>
                    <span className={`font-semibold tabular-nums shrink-0 ${item.isPaid ? 'text-success' : 'text-text-primary'}`}>
                      {formatBRL(item.amount)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="card p-5 space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                Fluxo de {monthLabel(currentMonth)}
              </h4>
              {quickNavLink('projections', 'Ver projeções')}
            </div>
            <div className="grid grid-cols-3 gap-2 text-xs tabular-nums">
              <div className="rounded-lg bg-surface-muted p-2.5">
                <span className="text-[10px] text-text-tertiary block">Receitas</span>
                <span className="font-bold text-success">{formatBRL(summary.income)}</span>
              </div>
              <div className="rounded-lg bg-surface-muted p-2.5">
                <span className="text-[10px] text-text-tertiary block">Despesas</span>
                <span className="font-bold text-danger">{formatBRL(summary.expense)}</span>
              </div>
              <div className="rounded-lg bg-surface-muted p-2.5">
                <span className="text-[10px] text-text-tertiary block">Saldo</span>
                <span className={`font-bold ${summary.balance >= 0 ? 'text-success' : 'text-danger'}`}>
                  {formatBRL(summary.balance)}
                </span>
              </div>
            </div>
          </div>
        </div>
      )
    }

    if (blockId === 'categoryChart') {
      return (
        <div className="space-y-4">
          <div className="card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                Comparativo Gasto × Orçamento
              </h4>
              {quickNavLink('budget', 'Editar limites')}
            </div>
            <div className="space-y-2.5">
              {categorySpending.slice(0, 6).map((cat) => (
                <div key={cat.category} className="space-y-1">
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="font-medium text-text-primary truncate">{cat.category}</span>
                    <span className="text-text-secondary">
                      <strong className={cat.over ? 'text-danger' : 'text-text-primary'}>{formatBRL(cat.spent)}</strong>
                      {cat.limit > 0 ? ` / ${formatBRL(cat.limit)}` : ''}
                    </span>
                  </div>
                  {cat.limit > 0 && (
                    <div className="h-1.5 w-full rounded-full bg-surface-muted overflow-hidden">
                      <div
                        className={`h-full rounded-full ${cat.over ? 'bg-danger' : 'bg-accent'}`}
                        style={{ width: `${Math.min(100, cat.percentage)}%` }}
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {topCategory && topCategoryExpenses.length > 0 && (
            <div className="card p-5 space-y-2.5">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                Maiores gastos em {topCategory.category}
              </h4>
              <ul className="space-y-2">
                {topCategoryExpenses.map(({ expense, amount }) => (
                  <li key={expense.id} className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate text-text-primary">{expense.description}</span>
                    <span className="font-semibold tabular-nums text-text-primary shrink-0">{formatBRL(amount)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )
    }

    if (blockId === 'goals') {
      const totalMissing = goals.reduce((s, g) => s + Math.max(0, g.targetAmount - g.currentAmount), 0)
      const monthlyCapacity = Math.max(0, summary.balance)
      const estMonths = monthlyCapacity > 0 && totalMissing > 0 ? Math.ceil(totalMissing / monthlyCapacity) : null

      return (
        <div className="space-y-4">
          <div className="card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-text-secondary flex items-center gap-1.5">
                <TrendingUp size={13} className="text-accent" /> Capacidade de Poupança ({monthLabel(currentMonth)})
              </h4>
              {quickNavLink('budget', 'Controlar gastos')}
            </div>
            <div className="grid grid-cols-2 gap-2.5 tabular-nums">
              <div className="rounded-xl bg-surface-muted/60 border border-border p-3">
                <span className="text-[10px] uppercase text-text-tertiary block">Sobra do mês</span>
                <span className={`text-base font-bold ${summary.balance >= 0 ? 'text-success' : 'text-danger'}`}>
                  {formatBRL(summary.balance)}
                </span>
              </div>
              <div className="rounded-xl bg-surface-muted/60 border border-border p-3">
                <span className="text-[10px] uppercase text-text-tertiary block">Falta p/ metas</span>
                <span className="text-base font-bold text-text-primary">{formatBRL(totalMissing)}</span>
              </div>
            </div>
            <p className="text-xs text-text-secondary">
              {estMonths
                ? `Mantendo essa sobra de ${formatBRL(monthlyCapacity)}/mês, faltam cerca de ${estMonths} ${estMonths === 1 ? 'mês' : 'meses'} para completar todas as metas.`
                : totalMissing === 0 && goals.length > 0
                  ? 'Todas as metas cadastradas já foram alcançadas!'
                  : 'Registre receitas e acompanhe a sobra mensal para acelerar seus aportes.'}
            </p>
          </div>

          <div className="card p-5 space-y-2.5">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
              Total aportado mês a mês
            </h4>
            {goalOpsByMonth.length === 0 ? (
              <p className="text-xs text-text-tertiary">
                Ainda não há aportes registrados. Clique em &quot;Registrar aporte&quot; em qualquer meta ao lado.
              </p>
            ) : (
              <div className="space-y-2">
                {goalOpsByMonth.map(([month, amount]) => (
                  <div key={month} className="flex items-center justify-between rounded-xl border border-border/70 px-3 py-2 text-xs tabular-nums">
                    <span className="capitalize font-medium text-text-primary">{monthLabel(month)}</span>
                    <span className="font-bold text-success">+{formatBRL(amount)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )
    }

    if (blockId === 'budget') {
      return (
        <div className="space-y-4">
          <Suspense fallback={<div className="card p-6 text-center text-xs text-text-tertiary">Carregando gráfico...</div>}>
            <CategoryChart />
          </Suspense>

          <div className="card p-5 space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
              Evolução vs. Mês Anterior ({monthLabel(previousMonth)})
            </h4>
            {categorySpending.length === 0 ? (
              <p className="text-xs text-text-tertiary">Sem despesas no mês selecionado.</p>
            ) : (
              <div className="space-y-2">
                {categorySpending.slice(0, 6).map((cat) => {
                  const prev = prevCategoryMap.get(cat.category) ?? 0
                  const diff = cat.spent - prev
                  return (
                    <div key={cat.category} className="flex items-center justify-between text-xs tabular-nums">
                      <span className="truncate font-medium text-text-primary">{cat.category}</span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-text-tertiary">ant. {formatBRL(prev)}</span>
                        <span className={`font-semibold ${diff > 0 ? 'text-danger' : diff < 0 ? 'text-success' : 'text-text-secondary'}`}>
                          {diff > 0 ? `+${formatBRL(diff)}` : formatBRL(diff)}
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      )
    }

    if (blockId === 'installments') {
      return (
        <div className="space-y-4">
          <div className="card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                Impacto nas próximas faturas
              </h4>
              {quickNavLink('projections', 'Ver projeções')}
            </div>
            <div className="space-y-2">
              {projections.slice(0, 6).map((p) => {
                const installmentPortion = p.expenses
                  .filter((e) => e.type !== 'income' && e.installments > 1)
                  .reduce((s, e) => s + Math.round(e.amount / e.installments), 0)
                return (
                  <div key={p.month} className="flex items-center justify-between rounded-xl border border-border/70 px-3 py-2 text-xs tabular-nums">
                    <span className="capitalize font-medium text-text-primary">{p.label}</span>
                    <span className="font-semibold text-accent">{formatBRL(installmentPortion)}/mês</span>
                  </div>
                )
              })}
            </div>
            <p className="text-[11px] text-text-tertiary tabular-nums">
              {activeInstallments.length} compra(s) parcelada(s) ativa(s) no momento.
            </p>
          </div>
        </div>
      )
    }

    // transactions
    const totalIncome = monthEntries
      .filter((e) => e.expense.type === 'income')
      .reduce((s, e) => s + e.amount, 0)
    const totalExpense = monthEntries
      .filter((e) => e.expense.type !== 'income')
      .reduce((s, e) => s + e.amount, 0)

    return (
      <div className="space-y-4">
        <div className="card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
              Resumo de {monthLabel(currentMonth)}
            </h4>
            {quickNavLink('budget', 'Ver orçamentos')}
          </div>
          <div className="grid grid-cols-3 gap-2 text-xs tabular-nums">
            <div className="rounded-xl bg-surface-muted p-3">
              <span className="text-[10px] text-text-tertiary block">Receitas</span>
              <span className="font-bold text-success">{formatBRL(totalIncome)}</span>
            </div>
            <div className="rounded-xl bg-surface-muted p-3">
              <span className="text-[10px] text-text-tertiary block">Despesas</span>
              <span className="font-bold text-danger">{formatBRL(totalExpense)}</span>
            </div>
            <div className="rounded-xl bg-surface-muted p-3">
              <span className="text-[10px] text-text-tertiary block">Saldo</span>
              <span className={`font-bold ${totalIncome - totalExpense >= 0 ? 'text-success' : 'text-danger'}`}>
                {formatBRL(totalIncome - totalExpense)}
              </span>
            </div>
          </div>
        </div>

        <Suspense fallback={<div className="card p-6 text-center text-xs text-text-tertiary">Carregando gráfico...</div>}>
          <CategoryChart />
        </Suspense>
      </div>
    )
  }

  return (
    <div className="space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-300">
      {/* Barra superior do modo foco */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-2 text-xs font-semibold text-text-secondary hover:border-accent/40 hover:text-accent transition-colors"
          >
            <ArrowLeft size={14} />
            Voltar à Visão Geral
          </button>
          <div>
            <h3 className="text-lg font-semibold text-text-primary leading-tight">
              {DASHBOARD_BLOCK_LABELS[blockId]}
            </h3>
            <p className="text-[11px] text-text-tertiary flex items-center gap-1">
              <Sparkles size={11} className="text-accent" />
              Modo focado com dados conectados de {monthLabel(currentMonth)}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onRegister}
          className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-3.5 py-2 text-xs font-semibold text-white shadow-sm shadow-accent/20 hover:bg-accent-hover transition-colors"
        >
          <Plus size={14} strokeWidth={2.5} />
          Registrar Transação
        </button>
      </div>

      {/* Área Principal + Painel Conectado */}
      <div className="grid grid-cols-1 xl:grid-cols-[1.45fr_1fr] gap-6 items-start">
        <section className="card p-6 sm:p-7 min-h-[420px]">
          <Suspense fallback={<div className="py-12 text-center text-xs text-text-tertiary">Carregando bloco...</div>}>
            {renderPrimary()}
          </Suspense>
        </section>

        <aside aria-label="Informações conectadas ao bloco" className="space-y-4">
          {renderConnectedPanel()}
        </aside>
      </div>
    </div>
  )
}

import { useEffect, useMemo, useState } from 'react'
import { Check, ChevronLeft, ChevronRight, Copy } from 'lucide-react'
import { useExpenseStore } from '../../store/useExpenseStore'
import {
  formatBRL,
  getCategorySpending,
  getEffectiveMonthBudgets,
  hasMonthSpecificBudget,
} from '../../utils/finance'
import type { CategorySpending } from '../../utils/finance'
import { getCategoryIcon, getCategoryType } from '../../utils/categoryIcons'
import { BudgetTooltip } from './BudgetTooltip'

function shiftMonthKey(monthKey: string, delta: -1 | 1): string {
  const [y, m] = monthKey.split('-').map(Number)
  const d = new Date(y, m - 1 + delta, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

interface CategoryBarProps extends CategorySpending {
  onLimitChange: (category: string, value: string) => void
  recentlySaved: boolean
  isMonthCustom: boolean
}

/* ── Barra de categoria com badge de status ── */
function CategoryBar({
  category,
  spent,
  limit,
  percentage,
  over,
  onLimitChange,
  iconKey,
  recentlySaved,
  isMonthCustom,
}: CategoryBarProps & { iconKey?: string }) {
  const Icon = getCategoryIcon(category, iconKey ? { [category]: iconKey } : undefined)
  const statusColor = over
    ? 'from-red-400 to-red-500'
    : percentage > 80
    ? 'from-amber-400 to-amber-500'
    : 'from-emerald-400 to-emerald-500'

  const statusBadge = over
    ? 'bg-red-50 text-red-600 border-red-200'
    : percentage > 80
    ? 'bg-amber-50 text-amber-600 border-amber-200'
    : 'bg-emerald-50 text-emerald-600 border-emerald-200'

  const statusLabel = over ? 'Acima' : percentage > 80 ? 'Atenção' : 'Ok'

  return (
    <div className="group p-3.5 rounded-2xl bg-surface border border-border hover:border-border-strong hover:shadow-sm transition-all duration-200">
      {/* ── Header: ícone + nome + badge ── */}
      <div className="flex items-start justify-between gap-1.5 mb-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Icon className="w-3.5 h-3.5 shrink-0 text-accent" strokeWidth={2.5} />
          <span className="text-xs font-semibold text-text-primary leading-tight truncate" title={category}>{category}</span>
        </div>
        <span className={`shrink-0 text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full border ${statusBadge}`}>
          {statusLabel}
        </span>
      </div>

      {/* ── Valores: gasto / limite ── */}
      <div className="flex items-baseline gap-1 mb-2.5">
        <span className={`text-sm font-display font-bold tabular-nums ${over ? 'text-danger' : 'text-text-primary'}`}>
          {formatBRL(spent)}
        </span>
        <span className="text-text-tertiary text-[10px]">/</span>
        <input
          type="text"
          inputMode="numeric"
          placeholder="Sem teto"
          aria-label={`Limite de orçamento para ${category}`}
          defaultValue={limit > 0 ? (limit / 100).toFixed(2) : ''}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.currentTarget.blur()
            }
          }}
          onBlur={(e) => onLimitChange(category, e.target.value)}
          className="w-20 text-[11px] font-mono tabular-nums bg-transparent border-b border-border focus:border-accent outline-none text-text-secondary placeholder:text-text-tertiary/70 transition-colors"
        />
        {recentlySaved && (
          <Check size={12} className="text-success shrink-0 animate-fade-in" aria-label="Limite salvo" />
        )}
      </div>

      {/* ── Barra com gradiente ── */}
      <div
        className="relative h-1.5 bg-surface-muted rounded-full overflow-hidden"
        role="progressbar"
        aria-valuenow={Math.round(percentage)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${category}: ${Math.round(percentage)}% do orçamento utilizado`}
      >
        <div
          className={`absolute left-0 top-0 h-full rounded-full bg-gradient-to-r ${statusColor} transition-all duration-700 ease-out`}
          style={{ width: `${Math.min(100, percentage)}%` }}
        />
      </div>

      {/* ── Footer: % + origem (mensal vs padrão) ── */}
      <div className="mt-1.5 flex items-center justify-between gap-2 h-3.5">
        {over ? (
          <span
            className="relative text-[9px] font-semibold text-danger cursor-help"
            tabIndex={0}
            role="status"
            aria-label={`Orçamento estourado: gasto de ${formatBRL(spent)} contra limite de ${limit > 0 ? formatBRL(limit) : 'não definido'}. Excedente de ${formatBRL(spent - limit)}.`}
          >
            +{formatBRL(spent - limit)}
            <BudgetTooltip>{`Gasto: ${formatBRL(spent)} · Limite: ${limit > 0 ? formatBRL(limit) : '—'} · Excedeu ${formatBRL(spent - limit)}`}</BudgetTooltip>
          </span>
        ) : limit > 0 ? (
          <span
            className="relative text-[9px] text-text-tertiary cursor-help group-hover:text-text-secondary transition-colors"
            tabIndex={0}
            role="status"
            aria-label={`${percentage.toFixed(0)}% do orçamento utilizado: ${formatBRL(spent)} gastos de ${formatBRL(limit)}. Restam ${formatBRL(Math.max(0, limit - spent))}.`}
          >
            {percentage.toFixed(0)}% usado
            <BudgetTooltip>{`Gasto: ${formatBRL(spent)} de ${formatBRL(limit)} · Restam ${formatBRL(Math.max(0, limit - spent))}`}</BudgetTooltip>
          </span>
        ) : (
          <span className="text-[9px] text-text-tertiary italic">sem teto</span>
        )}
        {limit > 0 && (
          <span className={`text-[9px] font-medium ${isMonthCustom ? 'text-accent' : 'text-text-tertiary'}`}>
            {isMonthCustom ? 'Do mês' : 'Padrão'}
          </span>
        )}
      </div>
    </div>
  )
}

export function BudgetManager() {
  const filters = useExpenseStore((s) => s.filters)
  const setBudgetForMonth = useExpenseStore((s) => s.setBudgetForMonth)
  const copyBudgetsFromMonth = useExpenseStore((s) => s.copyBudgetsFromMonth)
  const expenses = useExpenseStore((s) => s.expenses)
  const budgets = useExpenseStore((s) => s.budgets)
  const categories = useExpenseStore((s) => s.categories)
  const categoryIcons = useExpenseStore((s) => s.categoryIcons)
  const categoryTypes = useExpenseStore((s) => s.categoryTypes)

  const expenseCategories = useMemo(
    () => categories.filter((c) => getCategoryType(c, categoryTypes) === 'expense'),
    [categories, categoryTypes]
  )

  const defaultMonth = filters.month !== 'all' ? filters.month : new Date().toISOString().slice(0, 7)
  const [selectedMonth, setSelectedMonth] = useState(defaultMonth)

  useEffect(() => {
    if (filters.month !== 'all') setSelectedMonth(filters.month)
  }, [filters.month])

  const [savedCategory, setSavedCategory] = useState<string | null>(null)
  const spendingData = useMemo<CategorySpending[]>(
    () => getCategorySpending(expenses, selectedMonth, budgets, expenseCategories),
    [expenses, selectedMonth, budgets, expenseCategories]
  )

  const prevMonth = shiftMonthKey(selectedMonth, -1)
  const prevHasBudgets = useMemo(
    () => Object.values(getEffectiveMonthBudgets(budgets, prevMonth)).some((v) => v > 0),
    [budgets, prevMonth]
  )

  function handleLimitChange(category: string, value: string) {
    const normalized = value.replace(',', '.').replace(/[^\d.]/g, '')
    const cents = Math.round(parseFloat(normalized) * 100) || 0
    const currentEffective = getCategorySpending(expenses, selectedMonth, budgets, [category])[0]?.limit ?? 0
    if (currentEffective === cents && hasMonthSpecificBudget(budgets, category, selectedMonth)) return
    setBudgetForMonth(selectedMonth, category as any, cents)
    setSavedCategory(category)
    window.setTimeout(() => {
      setSavedCategory((cur) => (cur === category ? null : cur))
    }, 1800)
  }

  const totalBudget = spendingData.reduce((acc, d) => acc + d.limit, 0)
  const totalSpent = spendingData.reduce((acc, d) => acc + d.spent, 0)
  const overBudgetCount = spendingData.filter((d) => d.over).length

  return (
    <div className="space-y-5">
      {/* ── Header com seletor mês a mês e resumo ── */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-display font-semibold text-text-primary">Orçamento por Categoria</h3>
          <p className="text-[11px] text-text-tertiary mt-0.5">
            {spendingData.length} categorias ·{' '}
            {overBudgetCount > 0 ? `${overBudgetCount} acima do limite` : 'No limite'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center rounded-xl border border-border bg-surface-muted/60 p-0.5">
            <button
              type="button"
              onClick={() => setSelectedMonth((m) => shiftMonthKey(m, -1))}
              aria-label="Mês anterior no orçamento"
              className="rounded-lg p-1.5 text-text-secondary hover:bg-surface hover:text-text-primary transition-colors"
            >
              <ChevronLeft size={14} />
            </button>
            <span className="px-2.5 text-xs font-semibold capitalize text-text-primary tabular-nums min-w-[110px] text-center">
              {new Date(`${selectedMonth}-01T12:00:00`).toLocaleDateString('pt-BR', {
                month: 'short',
                year: 'numeric',
              })}
            </span>
            <button
              type="button"
              onClick={() => setSelectedMonth((m) => shiftMonthKey(m, 1))}
              aria-label="Próximo mês no orçamento"
              className="rounded-lg p-1.5 text-text-secondary hover:bg-surface hover:text-text-primary transition-colors"
            >
              <ChevronRight size={14} />
            </button>
          </div>

          {prevHasBudgets && (
            <button
              type="button"
              onClick={() => copyBudgetsFromMonth(prevMonth, selectedMonth)}
              title="Copiar limites do mês anterior para este mês"
              className="inline-flex items-center gap-1 rounded-xl border border-border bg-surface px-2.5 py-1.5 text-[11px] font-medium text-text-secondary hover:border-accent/40 hover:text-accent transition-colors"
            >
              <Copy size={11} />
              Copiar mês ant.
            </button>
          )}

          <div className="flex items-center gap-3 text-right">
            <div>
              <span className="text-[9px] text-text-tertiary block">Gasto</span>
              <span className="text-sm font-display font-bold text-text-primary tabular-nums">{formatBRL(totalSpent)}</span>
            </div>
            {totalBudget > 0 && (
              <div>
                <span className="text-[9px] text-text-tertiary block">Orçamento</span>
                <span className="text-sm font-display font-bold text-text-secondary tabular-nums">{formatBRL(totalBudget)}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── Grid responsivo de categorias ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
        {spendingData.map(({ category, spent, limit, percentage, over }) => (
          <CategoryBar
            key={`${selectedMonth}-${category}-${limit}`}
            category={category}
            spent={spent}
            limit={limit}
            percentage={percentage}
            over={over}
            iconKey={categoryIcons[category]}
            recentlySaved={savedCategory === category}
            isMonthCustom={hasMonthSpecificBudget(budgets, category, selectedMonth)}
            onLimitChange={handleLimitChange}
          />
        ))}
      </div>
      <p className="text-[11px] text-text-tertiary mt-1">
        Os valores são salvos especificamente para o mês selecionado — alterne entre os meses acima para acompanhar ou ajustar cada período.
      </p>

    </div>
  )
}

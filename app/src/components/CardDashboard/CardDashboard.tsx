import { useMemo, useState } from 'react'
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, LineChart, Line, XAxis, YAxis, CartesianGrid } from 'recharts'
import { addMonths, format, parseISO } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { Check, Pencil, PiggyBank, RotateCcw, Trash2, X } from 'lucide-react'
import { useExpenseStore } from '../../store/useExpenseStore'
import {
  CARD_PREPAYMENT_TAG,
  formatBRL,
  getMonthEntries,
  getMonthKey,
  isCardPrepayment,
  monthKeyOf,
  parseBRL,
  parseLocalDate,
  resolveCardBankId,
} from '../../utils/finance'
import type { CreditCardDef, Expense } from '../../utils/finance'
import { BankPickerModal } from '../BankPickerModal/BankPickerModal'
import { CardArt } from '../CardArt/CardArt'

const COLORS = [
  '#f97316', '#38bdf8', '#4ade80', '#facc15',
  '#a78bfa', '#fb7185', '#2dd4bf', '#818cf8',
]

interface CardDashboardProps {
  card: CreditCardDef
  onBack: () => void
  onEdit?: (card: CreditCardDef) => void
}

export function CardDashboard({ card, onBack, onEdit }: CardDashboardProps) {
  const expenses = useExpenseStore((s) => s.expenses)
  const banks = useExpenseStore((s) => s.banks)
  const filters = useExpenseStore((s) => s.filters)
  const cardId = card?.id
  const currentMonthKey = getMonthKey()
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonthKey)
  const linkedBank = useMemo(() => {
    if (!card) return null
    const bankId = resolveCardBankId(card, banks)
    return bankId ? banks.find((b) => b.id === bankId) ?? null : null
  }, [banks, card])
  const linkedBankBalance = useMemo(() => {
    if (!linkedBank) return 0
    return expenses.reduce((acc, e) => {
      if (e.bankId !== linkedBank.id) return acc
      if (e.type === 'income') return acc + e.amount
      if (e.cardId === 'cash' && (!e.isRecurring || e.isPaid)) return acc - e.amount
      return acc
    }, 0)
  }, [expenses, linkedBank])

  // Filtra despesas e abatimentos antecipados apenas deste cartão
  const cardExpenses = useMemo(() => {
    if (!cardId) return []
    return expenses.filter((e) => e.cardId === cardId && !isCardPrepayment(e))
  }, [expenses, cardId])

  const cardPrepayments = useMemo(() => {
    if (!cardId) return []
    return expenses.filter((e) => e.cardId === cardId && isCardPrepayment(e))
  }, [expenses, cardId])

  const currentMonthPrepaid = useMemo(
    () =>
      cardPrepayments
        .filter((e) => monthKeyOf(e.date) === currentMonthKey)
        .reduce((sum, e) => sum + e.amount, 0),
    [cardPrepayments, currentMonthKey]
  )

  // Resumo financeiro do cartão (mês atual ou filtro ativo)
  const summary = useMemo(() => {
    const isAllMonths = !filters.month || filters.month === 'all'
    const currentMonth = isAllMonths ? null : filters.month

    const filtered = cardExpenses.filter((e) =>
      currentMonth === null || e.date.startsWith(currentMonth)
    )

    const totalSpent = filtered.reduce((sum, e) => sum + e.amount, 0)
    const paidCount = filtered.filter((e) => e.isPaid).length
    const pendingCount = filtered.length - paidCount

    // Gasto do mês atual (independente do filtro ativo — usa helper canônico com parcelas e fuso local)
    const currentMonthKey = getMonthKey()
    const currentMonthTotal = getMonthEntries(cardExpenses, currentMonthKey)
      .filter(({ expense }) => expense.type !== 'income')
      .reduce((sum, entry) => sum + entry.amount, 0)

    // Evolução dos últimos 6 meses (gasto real por mês)
    const monthlyEvolution: { month: string; label: string; total: number }[] = []
    for (let i = 5; i >= 0; i--) {
      const pastDate = addMonths(new Date(), -i)
      const monthKey = format(pastDate, 'yyyy-MM')
      const label = format(pastDate, 'MMM', { locale: ptBR })

      const monthExpenses = cardExpenses.filter((e) => e.date.startsWith(monthKey))
      let monthTotal = 0
      monthExpenses.forEach((e) => {
        if (e.installments > 1) {
          monthTotal += Math.round(e.amount / e.installments)
        } else {
          monthTotal += e.amount
        }
      })

      monthlyEvolution.push({ month: monthKey, label, total: monthTotal })
    }

    return { totalSpent, paidCount, pendingCount, count: filtered.length, currentMonthTotal, monthlyEvolution }
  }, [cardExpenses, filters.month])

  // Gráfico por categoria (sincronizado com o mês selecionado no cartão — inclui à vista, parcelas e fixas)
  const categoryData = useMemo(() => {
    const totals: Record<string, number> = {}
    if (selectedMonth === 'all') {
      for (const e of cardExpenses) {
        if (e.type === 'income') continue
        totals[e.category] = (totals[e.category] ?? 0) + e.amount
      }
    } else {
      for (const { expense, amount } of getMonthEntries(cardExpenses, selectedMonth)) {
        if (expense.type === 'income') continue
        totals[expense.category] = (totals[expense.category] ?? 0) + amount
      }
    }
    return Object.entries(totals)
      .filter(([, value]) => value > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([name, value]) => ({ name, value }))
  }, [cardExpenses, selectedMonth])

  const total = useMemo(() => categoryData.reduce((sum, d) => sum + d.value, 0), [categoryData])

  // Guard: se card for undefined/null (race condition ou dado corrompido),
  // renderiza estado vazio em vez de crashar com tela branca
  if (!card || !card.id) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <p className="text-sm text-text-tertiary">Cartão não encontrado.</p>
        <button
          onClick={onBack}
          className="mt-4 px-4 py-2 rounded-lg bg-accent text-white text-sm font-medium hover:bg-accent/90 transition-colors"
        >
          Voltar
        </button>
      </div>
    )
  }

  const limitCents = card.limitCents ?? 0
  const effectiveCurrentTotal = Math.max(0, summary.currentMonthTotal - currentMonthPrepaid)
  const limitPct = limitCents > 0 ? Math.min(100, (effectiveCurrentTotal / limitCents) * 100) : 0
  const availableCents = limitCents > 0 ? Math.max(0, limitCents - effectiveCurrentTotal) : 0

  return (
    <div className="flex flex-col gap-6 animate-in fade-in duration-300">
      {/* Header do Dashboard do Cartão */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-2">
        <div className="flex items-center gap-4">
          <button
            onClick={onBack}
            className="p-2 rounded-lg hover:bg-border/50 text-text-secondary transition-colors"
            aria-label="Voltar"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M19 12H5M12 19l-7-7 7-7" />
            </svg>
          </button>
          <div className="flex items-center gap-3.5">
            <div className="w-32 sm:w-40 shrink-0">
              <CardArt card={card} flippable />
            </div>
            <div>
              <h2 className="text-xl font-bold text-text-primary">{card.name}</h2>
              <p className="text-xs text-text-tertiary">
                Dashboard detalhado do cartão · clique no cartão para girar
                {card.closingDay ? ` · Fecha dia ${card.closingDay}` : ''}
                {card.dueDay ? ` · Vence dia ${card.dueDay}` : ''}
              </p>
              {linkedBank && (
                <p className="mt-1 inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 py-0.5 text-[11px] font-medium text-text-secondary tabular-nums">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: linkedBank.color }} />
                  Conta vinculada: <strong className="text-text-primary">{linkedBank.name}</strong> · saldo{' '}
                  <strong className={linkedBankBalance >= summary.currentMonthTotal ? 'text-success' : 'text-danger'}>
                    {formatBRL(linkedBankBalance)}
                  </strong>
                </p>
              )}
            </div>
          </div>
        </div>
        {onEdit && (
          <button
            type="button"
            onClick={() => onEdit(card)}
            className="rounded-xl border border-border bg-surface px-3.5 py-2 text-xs font-semibold text-text-secondary hover:border-accent/40 hover:text-accent transition-colors"
          >
            Editar cartão
          </button>
        )}
      </div>

      {limitCents > 0 && (
        <div className="card p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-text-secondary">
              Uso do limite ({limitPct.toFixed(0)}%)
            </span>
            <span className="tabular-nums text-text-tertiary">
              {formatBRL(effectiveCurrentTotal)} de {formatBRL(limitCents)} ·{' '}
              <strong className={availableCents === 0 ? 'text-danger' : 'text-success'}>
                {formatBRL(availableCents)} disponível
              </strong>
              {currentMonthPrepaid > 0 && (
                <span className="ml-1 text-success">
                  (abatido {formatBRL(currentMonthPrepaid)})
                </span>
              )}
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-surface-muted overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                limitPct >= 90 ? 'bg-danger' : limitPct >= 70 ? 'bg-warning' : 'bg-accent'
              }`}
              style={{ width: `${limitPct}%` }}
            />
          </div>
        </div>
      )}

      {/* Cards de Resumo */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="card p-4">
          <p className="text-[10px] uppercase tracking-wider text-text-tertiary mb-1">Total Gasto</p>
          <p className="text-lg font-bold text-text-primary tabular-nums">{formatBRL(summary.totalSpent)}</p>
        </div>
        <div className="card p-4">
          <p className="text-[10px] uppercase tracking-wider text-text-tertiary mb-1">Transações</p>
          <p className="text-lg font-bold text-text-primary tabular-nums">{summary.count}</p>
        </div>
        <div className="card p-4">
          <p className="text-[10px] uppercase tracking-wider text-text-tertiary mb-1">Pendentes</p>
          <p className="text-lg font-bold text-danger tabular-nums">{summary.pendingCount}</p>
        </div>
        <div className="card p-4">
          <p className="text-[10px] uppercase tracking-wider text-text-tertiary mb-1">Gasto Este Mês</p>
          <p className="text-lg font-bold text-accent tabular-nums">{formatBRL(summary.currentMonthTotal)}</p>
        </div>
      </div>

      {/* Evolução de Uso do Cartão */}
      <div className="card p-6">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-text-secondary mb-4">
          Evolução de Uso (Últimos 6 Meses)
        </h3>
        <div className="h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={summary.monthlyEvolution} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 10, fill: 'var(--color-text-tertiary)' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tickFormatter={(v: number) => {
                  const reais = v / 100
                  return reais >= 1000 ? `${(reais / 1000).toFixed(1)}k` : String(Math.round(reais))
                }}
                tick={{ fontSize: 10, fill: 'var(--color-text-tertiary)' }}
                axisLine={false}
                tickLine={false}
                width={40}
              />
              <Tooltip
                content={({ active, payload, label }) => {
                  if (!active || !payload?.length) return null
                  const value = payload[0].value as number
                  return (
                    <div className="bg-surface border border-border rounded-lg px-3 py-2 shadow-lg text-xs z-50">
                      <p className="font-medium text-text-primary capitalize mb-0.5">{label}</p>
                      <p className="text-accent font-bold tabular-nums">{formatBRL(value)}</p>
                    </div>
                  )
                }}
              />
              <Line
                type="monotone"
                dataKey="total"
                stroke="#f97316"
                strokeWidth={2.5}
                dot={{ r: 4, fill: '#f97316', strokeWidth: 2, stroke: 'var(--color-surface)' }}
                activeDot={{ r: 6, fill: '#f97316', strokeWidth: 2, stroke: 'var(--color-surface)' }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Fatura e Histórico de Transações do Cartão */}
      <CardInvoiceHistory
        card={card}
        expenses={cardExpenses}
        prepayments={cardPrepayments}
        selectedMonth={selectedMonth}
        onSelectMonth={setSelectedMonth}
      />

      {/* Relatório de Parcelas */}
      <InstallmentsReport cardId={card.id} expenses={cardExpenses} />


      {/* Gráfico de Categorias do Cartão */}
      <div className="card p-6">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-text-secondary mb-4">
          Gastos por Categoria neste Cartão
        </h3>
        {categoryData.length === 0 ? (
          <div className="flex items-center justify-center py-12">
            <p className="text-sm text-text-tertiary">Sem despesas neste cartão</p>
          </div>
        ) : (
          <div className="flex flex-col md:flex-row items-center gap-8">
            <div className="w-48 h-48 relative shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categoryData}
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={80}
                    paddingAngle={3}
                    dataKey="value"
                    stroke="none"
                  >
                    {categoryData.map((_, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null
                      const { name, value } = payload[0].payload as { name: string; value: number }
                      const percent = total > 0 ? ((value / total) * 100).toFixed(1) : '0'
                      return (
                        <div className="bg-surface border border-border rounded-lg px-3 py-2 shadow-lg text-xs z-50">
                          <p className="font-medium text-text-primary">{name}</p>
                          <p className="text-text-secondary">{formatBRL(value)} ({percent}%)</p>
                        </div>
                      )
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="text-center">
                  <p className="text-[9px] uppercase tracking-wider text-text-tertiary mb-0.5">Total</p>
                  <p className="text-base font-bold text-text-primary leading-tight">{formatBRL(total)}</p>
                </div>
              </div>
            </div>

            {/* Legenda */}
            <div className="flex-1 w-full space-y-2">
              {categoryData.slice(0, 8).map((entry, index) => {
                const percent = total > 0 ? (entry.value / total) * 100 : 0
                const color = COLORS[index % COLORS.length]
                return (
                  <div key={entry.name}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
                        <span className="text-text-primary truncate">{entry.name}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 ml-2">
                        <span className="text-text-tertiary text-[10px] tabular-nums">{percent.toFixed(0)}%</span>
                        <span className="text-text-primary font-medium tabular-nums">{formatBRL(entry.value)}</span>
                      </div>
                    </div>
                    <div className="h-1.5 w-full bg-border/30 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{ width: `${percent}%`, backgroundColor: color }}
                      />
                    </div>
                  </div>
                )
              })}
              {categoryData.length > 8 && (
                <p className="text-[10px] text-text-tertiary text-center pt-1">
                  +{categoryData.length - 8} outras categorias
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// --- Fatura e Histórico de Transações do Cartão ---

interface CardHistoryItem {
  expense: Expense
  amount: number
  isPaidInView: boolean
}

function CardInvoiceHistory({
  card,
  expenses,
  prepayments,
  selectedMonth,
  onSelectMonth,
}: {
  card: CreditCardDef
  expenses: Expense[]
  prepayments: Expense[]
  selectedMonth: string
  onSelectMonth: (month: string) => void
}) {
  const banks = useExpenseStore((s) => s.banks)
  const activeScope = useExpenseStore((s) => s.activeScope)
  const activeMemberId = useExpenseStore((s) => s.activeMemberId)
  const addExpense = useExpenseStore((s) => s.addExpense)
  const removeExpense = useExpenseStore((s) => s.removeExpense)
  const updateExpense = useExpenseStore((s) => s.updateExpense)
  const setEditingId = useExpenseStore((s) => s.setEditingId)
  const addToast = useExpenseStore((s) => s.addToast)

  const currentMonthKey = getMonthKey()
  const [payTarget, setPayTarget] = useState<{ kind: 'invoice' } | { kind: 'single'; item: CardHistoryItem } | null>(null)
  const [prepayOpen, setPrepayOpen] = useState(false)
  const [prepayAmount, setPrepayAmount] = useState('')
  const [prepayBankId, setPrepayBankId] = useState('')
  const [prepayNote, setPrepayNote] = useState('')

  const availableMonths = useMemo(() => {
    const months = new Set<string>([currentMonthKey])
    for (const e of [...expenses, ...prepayments]) {
      months.add(monthKeyOf(e.date))
      if (e.installments > 1) {
        const start = parseLocalDate(e.date)
        for (let i = 0; i < e.installments; i++) {
          months.add(getMonthKey(addMonths(start, i)))
        }
      }
    }
    return Array.from(months).sort().reverse()
  }, [expenses, prepayments, currentMonthKey])

  const visiblePrepayments = useMemo(() => {
    const list =
      selectedMonth === 'all'
        ? prepayments
        : prepayments.filter((p) => monthKeyOf(p.date) === selectedMonth)
    return [...list].sort((a, b) => parseLocalDate(b.date).getTime() - parseLocalDate(a.date).getTime())
  }, [prepayments, selectedMonth])

  const prepaidAmount = visiblePrepayments.reduce((sum, p) => sum + p.amount, 0)

  const items = useMemo<CardHistoryItem[]>(() => {
    if (selectedMonth === 'all') {
      return [...expenses]
        .sort((a, b) => parseLocalDate(b.date).getTime() - parseLocalDate(a.date).getTime())
        .map((expense) => ({
          expense,
          amount: expense.amount,
          isPaidInView: expense.isPaid,
        }))
    }

    const target = parseLocalDate(`${selectedMonth}-01`)
    const result: CardHistoryItem[] = []
    for (const expense of expenses) {
      if (expense.type === 'income') continue
      if (expense.isRecurring) {
        const origin = parseLocalDate(expense.date)
        if (target.getTime() < new Date(origin.getFullYear(), origin.getMonth(), 1).getTime()) continue
        result.push({ expense, amount: expense.amount, isPaidInView: expense.isPaid })
        continue
      }
      if (expense.installments > 1) {
        const start = parseLocalDate(expense.date)
        const idx = (target.getFullYear() - start.getFullYear()) * 12 + (target.getMonth() - start.getMonth())
        if (idx >= 0 && idx < expense.installments) {
          const base = Math.floor(expense.amount / expense.installments)
          const amount = idx === expense.installments - 1 ? expense.amount - base * (expense.installments - 1) : base
          result.push({
            expense,
            amount,
            isPaidInView: expense.isPaid || idx < (expense.paidInstallments ?? 0),
          })
        }
        continue
      }
      if (monthKeyOf(expense.date) === selectedMonth) {
        result.push({ expense, amount: expense.amount, isPaidInView: expense.isPaid })
      }
    }

    return result.sort((a, b) => parseLocalDate(b.expense.date).getTime() - parseLocalDate(a.expense.date).getTime())
  }, [expenses, selectedMonth])

  const totalAmount = items.reduce((s, i) => s + i.amount, 0)
  const pendingItems = items.filter((i) => !i.isPaidInView)
  const grossPendingAmount = pendingItems.reduce((s, i) => s + i.amount, 0)
  const pendingAmount = Math.max(0, grossPendingAmount - prepaidAmount)

  const handleOpenPrepay = () => {
    const defaultBankId = resolveCardBankId(card, banks) ?? (banks.length === 1 ? banks[0].id : '')
    setPrepayAmount('')
    setPrepayBankId(defaultBankId)
    setPrepayNote('')
    setPrepayOpen(true)
  }

  const handlePrepayAmountChange = (raw: string) => {
    if (!raw) {
      setPrepayAmount('')
      return
    }
    const cleaned = raw.replace(/[^\d.,]/g, '').replace(/\./g, '')
    if (!cleaned || cleaned === ',') {
      setPrepayAmount('')
      return
    }
    const commaIdx = cleaned.indexOf(',')
    const rawInt = commaIdx >= 0 ? cleaned.slice(0, commaIdx) : cleaned
    const rawDec = commaIdx >= 0 ? cleaned.slice(commaIdx + 1).replace(/,/g, '').slice(0, 2) : undefined
    const intDigits = rawInt.replace(/^0+(?=\d)/, '') || '0'
    const intFmt = intDigits.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
    setPrepayAmount(rawDec !== undefined ? `${intFmt},${rawDec}` : intFmt)
  }

  const prepayCents = parseBRL(prepayAmount.replace(/\./g, ''))

  const handleConfirmPrepay = (e: React.FormEvent) => {
    e.preventDefault()
    if (prepayCents <= 0) return
    const now = new Date()
    const todayLocal = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    const targetDate =
      selectedMonth === 'all' || selectedMonth === currentMonthKey
        ? todayLocal
        : `${selectedMonth}-01`
    const bankName = banks.find((b) => b.id === prepayBankId)?.name

    addExpense({
      description: prepayNote.trim() || `Abatimento antecipado · ${card.name}`,
      date: targetDate,
      amount: prepayCents,
      dueDay: card.dueDay ?? 10,
      installments: 1,
      paidInstallments: 1,
      isPaid: true,
      isRecurring: false,
      category: 'Pagamento de Fatura',
      cardId: card.id,
      bankId: prepayBankId || undefined,
      memberId: activeMemberId ?? undefined,
      type: 'expense',
      tags: [CARD_PREPAYMENT_TAG],
      scope: activeScope,
    })

    addToast(
      bankName
        ? `Abatimento de ${formatBRL(prepayCents)} registrado via ${bankName}!`
        : `Abatimento de ${formatBRL(prepayCents)} registrado na fatura!`,
      'success'
    )
    setPrepayOpen(false)
  }

  const markItemPaid = (expense: Expense, bankId: string) => {
    if (expense.installments > 1) {
      const nextPaid = Math.min(expense.installments, (expense.paidInstallments ?? 0) + 1)
      updateExpense(expense.id, {
        paidInstallments: nextPaid,
        isPaid: nextPaid >= expense.installments,
        bankId: bankId || expense.bankId,
      })
    } else {
      updateExpense(expense.id, {
        isPaid: true,
        paidInstallments: 1,
        bankId: bankId || expense.bankId,
      })
    }
  }

  const reopenItem = (expense: Expense) => {
    if (expense.installments > 1) {
      const nextPaid = Math.max(0, (expense.paidInstallments ?? 1) - 1)
      updateExpense(expense.id, {
        paidInstallments: nextPaid,
        isPaid: false,
      })
    } else {
      updateExpense(expense.id, { isPaid: false, paidInstallments: 0 })
    }
  }

  const handleConfirmPayment = (bankId: string) => {
    if (!payTarget) return
    const bankName = banks.find((b) => b.id === bankId)?.name
    if (payTarget.kind === 'invoice') {
      for (const item of pendingItems) {
        markItemPaid(item.expense, bankId)
      }
      addToast(
        bankName
          ? `Fatura de ${card.name} paga via ${bankName}!`
          : `Fatura de ${card.name} marcada como paga!`,
        'success'
      )
    } else {
      markItemPaid(payTarget.item.expense, bankId)
      addToast(
        bankName
          ? `"${payTarget.item.expense.description}" paga via ${bankName}!`
          : `"${payTarget.item.expense.description}" marcada como paga!`,
        'success'
      )
    }
  }

  return (
    <div className="card p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
            Fatura e Histórico do Cartão
          </h3>
          <p className="text-[11px] text-text-tertiary mt-0.5 tabular-nums">
            Total: <strong className="text-text-primary">{formatBRL(totalAmount)}</strong>
            {prepaidAmount > 0 && (
              <> · Abatido: <strong className="text-success">-{formatBRL(prepaidAmount)}</strong></>
            )}
            {pendingAmount > 0 ? (
              <> · Restante: <strong className="text-warning">{formatBRL(pendingAmount)}</strong></>
            ) : items.length > 0 ? (
              <> · <strong className="text-success">Tudo pago</strong></>
            ) : null}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {pendingAmount > 0 && (
            <button
              type="button"
              onClick={handleOpenPrepay}
              className="inline-flex items-center gap-1.5 rounded-xl border border-accent/35 bg-accent/10 px-3 py-2 text-xs font-semibold text-accent hover:bg-accent hover:text-white active:scale-[0.98] transition-all"
            >
              <PiggyBank size={14} strokeWidth={2.2} />
              Abater valor
            </button>
          )}
          {items.length > 0 && (
            pendingAmount > 0 ? (
              <button
                type="button"
                onClick={() => setPayTarget({ kind: 'invoice' })}
                className="inline-flex items-center gap-1.5 rounded-xl bg-success px-3.5 py-2 text-xs font-semibold text-white hover:bg-success/90 active:scale-[0.98] transition-all shadow-sm"
              >
                <Check size={14} strokeWidth={2.5} />
                Pagar fatura ({formatBRL(pendingAmount)})
              </button>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-xl bg-success/10 px-3 py-1.5 text-xs font-semibold text-success">
                <Check size={14} strokeWidth={2.5} />
                Fatura paga
              </span>
            )
          )}
        </div>
      </div>

      {/* Filtro de mês */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => onSelectMonth(currentMonthKey)}
          className={`px-3 py-1.5 rounded-lg text-[11px] font-medium transition-all ${
            selectedMonth === currentMonthKey
              ? 'bg-accent text-white shadow-sm'
              : 'bg-border/30 text-text-secondary hover:bg-border/50'
          }`}
        >
          Mês Atual
        </button>
        <button
          type="button"
          onClick={() => onSelectMonth('all')}
          className={`px-3 py-1.5 rounded-lg text-[11px] font-medium transition-all ${
            selectedMonth === 'all'
              ? 'bg-accent text-white shadow-sm'
              : 'bg-border/30 text-text-secondary hover:bg-border/50'
          }`}
        >
          Todos
        </button>
        {availableMonths
          .filter((m) => m !== currentMonthKey)
          .slice(0, 6)
          .map((m) => {
            const label = format(parseLocalDate(`${m}-01`), 'MMM/yy', { locale: ptBR })
            return (
              <button
                key={m}
                type="button"
                onClick={() => onSelectMonth(m)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium capitalize transition-all ${
                  selectedMonth === m
                    ? 'bg-accent text-white shadow-sm'
                    : 'bg-border/30 text-text-secondary hover:bg-border/50'
                }`}
              >
                {label}
              </button>
            )
          })}
      </div>

      {/* Abatimentos antecipados registrados neste período */}
      {visiblePrepayments.length > 0 && (
        <div className="rounded-xl border border-success/25 bg-success/5 p-3 space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-success">
            Abatimentos antecipados
          </p>
          {visiblePrepayments.map((prep) => {
            const bankName = prep.bankId ? banks.find((b) => b.id === prep.bankId)?.name : null
            return (
              <div key={prep.id} className="flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <p className="font-medium text-text-primary truncate">{prep.description}</p>
                  <p className="text-[10px] text-text-tertiary">
                    {parseLocalDate(prep.date).toLocaleDateString('pt-BR')}
                    {bankName ? ` · via ${bankName}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-bold text-success tabular-nums">-{formatBRL(prep.amount)}</span>
                  <button
                    type="button"
                    onClick={() => removeExpense(prep.id)}
                    className="p-1 rounded-md text-text-tertiary hover:text-danger hover:bg-danger/10 transition-colors"
                    title="Remover abatimento"
                    aria-label={`Remover ${prep.description}`}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Lista de compras do cartão */}
      {items.length === 0 ? (
        <p className="py-8 text-center text-sm text-text-tertiary">
          Nenhuma transação registrada neste cartão neste período.
        </p>
      ) : (
        <div className="divide-y divide-border/40">
          {items.map((item) => {
            const { expense, amount, isPaidInView } = item
            const paidBankName = expense.bankId ? banks.find((b) => b.id === expense.bankId)?.name : null
            return (
              <div
                key={`${expense.id}-${selectedMonth}`}
                className={`flex items-center justify-between gap-3 py-3 transition-opacity ${
                  isPaidInView ? 'opacity-70' : ''
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className={`text-sm font-medium truncate ${isPaidInView ? 'line-through text-text-tertiary' : 'text-text-primary'}`}>
                      {expense.description}
                    </p>
                    {expense.installments > 1 && (
                      <span className="shrink-0 rounded bg-surface-muted px-1.5 py-0.5 text-[10px] font-semibold text-text-secondary">
                        {expense.paidInstallments}/{expense.installments}x
                      </span>
                    )}
                    {expense.isRecurring && (
                      <span className="shrink-0 rounded bg-warning/10 px-1.5 py-0.5 text-[10px] font-semibold text-warning">
                        Fixa
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-text-tertiary mt-0.5">
                    {parseLocalDate(expense.date).toLocaleDateString('pt-BR')} · {expense.category}
                    {isPaidInView && paidBankName ? ` · Paga via ${paidBankName}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className={`text-sm font-bold tabular-nums ${isPaidInView ? 'text-success' : 'text-text-primary'}`}>
                    {formatBRL(amount)}
                  </span>

                  {isPaidInView ? (
                    <button
                      type="button"
                      onClick={() => reopenItem(expense)}
                      className="inline-flex items-center gap-1 rounded-lg bg-success/10 px-2 py-1 text-[11px] font-medium text-success hover:bg-warning/15 hover:text-warning transition-colors"
                      title="Reabrir pagamento"
                      aria-label={`Reabrir ${expense.description}`}
                    >
                      <RotateCcw size={12} />
                      <span className="hidden sm:inline">Reabrir</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setPayTarget({ kind: 'single', item })}
                      className="inline-flex items-center gap-1 rounded-lg bg-accent/10 px-2.5 py-1 text-[11px] font-semibold text-accent hover:bg-accent hover:text-white transition-colors"
                      title="Pagar esta conta específica"
                      aria-label={`Pagar ${expense.description}`}
                    >
                      <Check size={12} />
                      Pagar
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setEditingId(expense.id)}
                    className="p-1.5 rounded-lg text-text-tertiary hover:text-text-primary hover:bg-surface-muted transition-colors"
                    title="Editar transação"
                    aria-label={`Editar ${expense.description}`}
                  >
                    <Pencil size={13} />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <BankPickerModal
        isOpen={payTarget !== null}
        description={
          payTarget?.kind === 'invoice'
            ? `Fatura ${card.name} (${pendingItems.length} ${pendingItems.length === 1 ? 'conta' : 'contas'})`
            : payTarget?.item.expense.description ?? ''
        }
        amount={payTarget?.kind === 'invoice' ? pendingAmount : payTarget?.item.amount ?? 0}
        onClose={() => setPayTarget(null)}
        onConfirm={handleConfirmPayment}
      />

      {/* Modal de abatimento / pagamento antecipado */}
      {prepayOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/45 backdrop-blur-sm animate-fade-in"
            onClick={() => setPrepayOpen(false)}
            aria-hidden="true"
          />
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="prepay-card-title"
            onSubmit={handleConfirmPrepay}
            className="relative w-full max-w-sm card p-6 animate-scale-in space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-accent">
                  Pagamento antecipado
                </p>
                <h3 id="prepay-card-title" className="text-base font-bold text-text-primary mt-0.5">
                  Abater fatura · {card.name}
                </h3>
                <p className="text-xs text-text-secondary mt-0.5 tabular-nums">
                  Pendente atual: <strong className="text-text-primary">{formatBRL(pendingAmount)}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPrepayOpen(false)}
                className="p-1.5 rounded-lg text-text-tertiary hover:bg-surface-hover"
                aria-label="Fechar"
              >
                <X size={16} />
              </button>
            </div>

            <div>
              <label htmlFor="prepay-amount" className="block text-xs font-semibold text-text-secondary mb-1">
                Quanto você quer abater? (R$)
              </label>
              <input
                id="prepay-amount"
                type="text"
                inputMode="decimal"
                autoFocus
                required
                value={prepayAmount}
                onChange={(e) => handlePrepayAmountChange(e.target.value)}
                placeholder="Ex: 100,00"
                className="w-full rounded-xl border border-border bg-surface-muted px-3.5 py-2.5 text-base font-bold text-text-primary tabular-nums focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
              />
              {prepayCents > 0 && (
                <p className="mt-1.5 text-[11px] text-success font-medium tabular-nums">
                  Restará na fatura: {formatBRL(Math.max(0, pendingAmount - prepayCents))}
                </p>
              )}
            </div>

            {banks.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-text-secondary mb-1.5">
                  De qual conta saiu? (opcional)
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {banks.map((bank) => (
                    <button
                      key={bank.id}
                      type="button"
                      onClick={() => setPrepayBankId(prepayBankId === bank.id ? '' : bank.id)}
                      className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-all ${
                        prepayBankId === bank.id
                          ? 'border-accent bg-accent/10 text-accent'
                          : 'border-border bg-surface text-text-secondary hover:border-text-tertiary/40'
                      }`}
                    >
                      <span className="w-2 h-2 rounded-full" style={{ backgroundColor: bank.color }} />
                      {bank.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <label htmlFor="prepay-note" className="block text-xs font-semibold text-text-secondary mb-1">
                Descrição (opcional)
              </label>
              <input
                id="prepay-note"
                type="text"
                value={prepayNote}
                onChange={(e) => setPrepayNote(e.target.value)}
                placeholder={`Abatimento antecipado · ${card.name}`}
                className="w-full rounded-xl border border-border bg-surface-muted px-3 py-2 text-xs text-text-primary focus:border-accent focus:outline-none"
              />
            </div>

            <div className="flex gap-2 pt-2 border-t border-border">
              <button
                type="button"
                onClick={() => setPrepayOpen(false)}
                className="flex-1 py-2.5 px-4 rounded-xl border border-border text-text-secondary hover:bg-surface-hover text-xs font-medium"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={prepayCents <= 0}
                className="flex-1 py-2.5 px-4 rounded-xl bg-accent text-white hover:bg-accent/90 text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Registrar abatimento
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

// --- Componente de Relatório de Parcelas Expandido ---

interface InstallmentRow {
  expenseId: string
  description: string
  category: string
  installmentNumber: number
  totalInstallments: number
  dueDate: Date
  dueMonthKey: string
  value: number
  isPaid: boolean
}

function InstallmentsReport({ cardId, expenses }: { cardId: string; expenses: ReturnType<typeof useExpenseStore.getState>['expenses'] }) {
  const currentMonthKey = format(new Date(), 'yyyy-MM')
  const [monthFilter, setMonthFilter] = useState<string>(currentMonthKey)

  // Gera todas as parcelas individuais de todas as despesas parceladas do cartão
  const allInstallments = useMemo<InstallmentRow[]>(() => {
    const rows: InstallmentRow[] = []
    const installmentsExpenses = expenses.filter((e) => e.cardId === cardId && e.installments > 1)

    for (const expense of installmentsExpenses) {
      const baseDate = parseISO(expense.date)
      const installmentValue = Math.round(expense.amount / expense.installments)
      const paidCount = expense.paidInstallments ?? 0

      for (let i = 0; i < expense.installments; i++) {
        const dueDate = addMonths(baseDate, i)
        const isPaid = i < paidCount
        rows.push({
          expenseId: expense.id,
          description: expense.description,
          category: expense.category,
          installmentNumber: i + 1,
          totalInstallments: expense.installments,
          dueDate,
          dueMonthKey: format(dueDate, 'yyyy-MM'),
          value: installmentValue,
          isPaid,
        })
      }
    }

    return rows.sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime())
  }, [expenses, cardId])

  // Meses disponíveis para filtro
  const availableMonths = useMemo(() => {
    const months = new Set(allInstallments.map((r) => r.dueMonthKey))
    return Array.from(months).sort()
  }, [allInstallments])

  // Filtra pelo mês selecionado
  const filteredInstallments = useMemo(() => {
    if (monthFilter === 'all') return allInstallments
    return allInstallments.filter((r) => r.dueMonthKey === monthFilter)
  }, [allInstallments, monthFilter])

  // Resumo do filtro
  const summaryStats = useMemo(() => {
    const total = filteredInstallments.length
    const paid = filteredInstallments.filter((r) => r.isPaid).length
    const pending = total - paid
    const pendingValue = filteredInstallments.filter((r) => !r.isPaid).reduce((sum, r) => sum + r.value, 0)
    return { total, paid, pending, pendingValue }
  }, [filteredInstallments])

  const handlePayInstallment = (expenseId: string, currentPaid: number, totalInst: number) => {
    useExpenseStore.getState().updateExpense(expenseId, {
      paidInstallments: currentPaid + 1,
      isPaid: currentPaid + 1 >= totalInst,
    })
  }

  return (
    <div className="card p-6">
      {/* Header com título e filtro dinâmico */}
      <div className="flex flex-col gap-3 mb-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
            Relatório de Parcelas
          </h3>
        </div>
        {/* Botões de filtro dinâmicos */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => setMonthFilter(currentMonthKey)}
            className={`px-3 py-1.5 rounded-lg text-[11px] font-medium transition-all duration-200 ${
              monthFilter === currentMonthKey
                ? 'bg-accent text-white shadow-sm'
                : 'bg-border/30 text-text-secondary hover:bg-border/50 hover:text-text-primary'
            }`}
          >
            Mês Atual
          </button>
          <button
            onClick={() => setMonthFilter('all')}
            className={`px-3 py-1.5 rounded-lg text-[11px] font-medium transition-all duration-200 ${
              monthFilter === 'all'
                ? 'bg-accent text-white shadow-sm'
                : 'bg-border/30 text-text-secondary hover:bg-border/50 hover:text-text-primary'
            }`}
          >
            Todos
          </button>
          {availableMonths.length > 0 && (
            <div className="h-4 w-px bg-border/50 mx-1" />
          )}
          {availableMonths.map((m) => {
            const date = parseISO(`${m}-01`)
            const label = format(date, 'MMM/yy', { locale: ptBR })
            const isActive = monthFilter === m
            return (
              <button
                key={m}
                onClick={() => setMonthFilter(m)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition-all duration-200 capitalize ${
                  isActive
                    ? 'bg-accent text-white shadow-sm'
                    : 'bg-border/30 text-text-secondary hover:bg-border/50 hover:text-text-primary'
                }`}
              >
                {label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Mini resumo do filtro */}
      {filteredInstallments.length > 0 && (
        <div className="flex items-center gap-4 mb-4 text-[10px] text-text-tertiary">
          <span>{summaryStats.total} parcelas</span>
          <span className="text-success">{summaryStats.paid} pagas</span>
          <span className="text-warning">{summaryStats.pending} pendentes</span>
          <span className="ml-auto font-medium text-text-secondary tabular-nums">
            Pendente: {formatBRL(summaryStats.pendingValue)}
          </span>
        </div>
      )}

      {filteredInstallments.length === 0 ? (
        <div className="flex items-center justify-center py-8">
          <p className="text-sm text-text-tertiary">
            {allInstallments.length === 0
              ? 'Nenhuma despesa parcelada neste cartão'
              : 'Nenhuma parcela neste mês'}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border/50 text-[10px] uppercase tracking-wider text-text-tertiary">
                <th className="pb-2 pr-4 font-medium">Descrição</th>
                <th className="pb-2 pr-4 font-medium">Parcela</th>
                <th className="pb-2 pr-4 font-medium">Vencimento</th>
                <th className="pb-2 pr-4 font-medium text-right">Valor</th>
                <th className="pb-2 pr-4 font-medium text-center">Status</th>
                <th className="pb-2 font-medium text-center">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/30">
              {filteredInstallments.map((row) => (
                <tr key={`${row.expenseId}-${row.installmentNumber}`} className="group hover:bg-border/20 transition-colors">
                  <td className="py-2.5 pr-4">
                    <p className="text-text-primary font-medium truncate max-w-[180px]">{row.description}</p>
                    <p className="text-[10px] text-text-tertiary">{row.category}</p>
                  </td>
                  <td className="py-2.5 pr-4 tabular-nums text-text-secondary text-xs">
                    {row.installmentNumber}/{row.totalInstallments}
                  </td>
                  <td className="py-2.5 pr-4 tabular-nums text-text-secondary text-xs">
                    {format(row.dueDate, 'dd/MM/yyyy')}
                  </td>
                  <td className="py-2.5 pr-4 text-right tabular-nums text-text-primary font-medium text-xs">
                    {formatBRL(row.value)}
                  </td>
                  <td className="py-2.5 pr-4 text-center">
                    {row.isPaid ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-medium text-success bg-success/10 px-2 py-0.5 rounded-full">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6L9 17l-5-5"/></svg>
                        Paga
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[10px] font-medium text-warning bg-warning/10 px-2 py-0.5 rounded-full">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>
                        Pendente
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 text-center">
                    {!row.isPaid && (
                      <button
                        onClick={() => {
                          const expense = expenses.find((e) => e.id === row.expenseId)
                          if (expense) {
                            handlePayInstallment(row.expenseId, expense.paidInstallments ?? 0, expense.installments)
                          }
                        }}
                        className="inline-flex items-center gap-1 text-[10px] font-medium text-accent hover:text-accent/80 hover:bg-accent/10 px-2 py-1 rounded transition-colors"
                        title="Marcar parcela como paga"
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6L9 17l-5-5"/></svg>
                        Pagar
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
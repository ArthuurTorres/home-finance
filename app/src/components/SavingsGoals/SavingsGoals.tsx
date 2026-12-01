import { useMemo, useState } from 'react'
import { Calendar, History } from 'lucide-react'
import { useExpenseStore } from '../../store/useExpenseStore'
import { formatBRL } from '../../utils/finance'

function formatMonthLabel(monthKey: string): string {
  if (!/^\d{4}-\d{2}$/.test(monthKey)) return monthKey
  return new Date(`${monthKey}-01T12:00:00`).toLocaleDateString('pt-BR', {
    month: 'short',
    year: 'numeric',
  })
}

export function SavingsGoals() {
  const goals = useExpenseStore((s) => s.goals)
  const goalOperations = useExpenseStore((s) => s.goalOperations)
  const filters = useExpenseStore((s) => s.filters)
  const addGoal = useExpenseStore((s) => s.addGoal)
  const removeGoal = useExpenseStore((s) => s.removeGoal)
  const contributeToGoal = useExpenseStore((s) => s.contributeToGoal)

  const currentMonthKey = new Date().toISOString().slice(0, 7)
  const [monthFilter, setMonthFilter] = useState<string>(
    filters.month !== 'all' ? filters.month : 'all'
  )
  const [isAdding, setIsAdding] = useState(false)
  const [newName, setNewName] = useState('')
  const [newTarget, setNewTarget] = useState('')
  const [newGoalMonth, setNewGoalMonth] = useState(currentMonthKey)
  const [contributingId, setContributingId] = useState<string | null>(null)
  const [contributeAmount, setContributeAmount] = useState('')
  const [contributeMonth, setContributeMonth] = useState(currentMonthKey)
  const [contributeNote, setContributeNote] = useState('')
  const [showOps, setShowOps] = useState(false)

  const visibleGoals = useMemo(() => {
    if (monthFilter === 'all') return goals
    return goals.filter((g) => !g.deadline || g.deadline.startsWith(monthFilter))
  }, [goals, monthFilter])

  const visibleOps = useMemo(() => {
    if (monthFilter === 'all') return goalOperations
    return goalOperations.filter((op) => op.month === monthFilter)
  }, [goalOperations, monthFilter])

  const opsByMonth = useMemo(() => {
    const map = new Map<string, { month: string; total: number; items: typeof visibleOps }>()
    for (const op of visibleOps) {
      const bucket = map.get(op.month) ?? { month: op.month, total: 0, items: [] }
      bucket.total += op.amount
      bucket.items.push(op)
      map.set(op.month, bucket)
    }
    return [...map.values()].sort((a, b) => b.month.localeCompare(a.month))
  }, [visibleOps])

  const completedCount = visibleGoals.filter((g) => g.currentAmount >= g.targetAmount).length
  const totalSaved = visibleGoals.reduce((sum, g) => sum + g.currentAmount, 0)
  const totalTarget = visibleGoals.reduce((sum, g) => sum + g.targetAmount, 0)

  function handleAdd() {
    if (!newName.trim() || !newTarget) return
    const normalized = newTarget.replace(',', '.').replace(/[^\d.]/g, '')
    const cents = Math.round(parseFloat(normalized) * 100) || 0
    if (cents <= 0) return

    addGoal({
      name: newName.trim(),
      targetAmount: cents,
      currentAmount: 0,
      deadline: newGoalMonth || undefined,
    })
    setNewName('')
    setNewTarget('')
    setIsAdding(false)
  }

  function handleContribute(id: string, amount: string) {
    const normalized = amount.replace(',', '.').replace(/[^\d.]/g, '')
    const cents = Math.round(parseFloat(normalized) * 100) || 0
    if (cents > 0) {
      contributeToGoal(id, cents, { month: contributeMonth, note: contributeNote })
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-display text-nude-800">Metas de Poupança</h3>
        <div className="flex items-center gap-2">
          <div className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface-muted p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setMonthFilter('all')}
              className={`rounded-md px-2 py-1 font-medium transition-colors ${
                monthFilter === 'all' ? 'bg-surface text-accent shadow-xs' : 'text-text-tertiary hover:text-text-primary'
              }`}
            >
              Todas
            </button>
            <input
              type="month"
              value={monthFilter === 'all' ? '' : monthFilter}
              onChange={(e) => setMonthFilter(e.target.value || 'all')}
              aria-label="Filtrar metas por mês"
              className="rounded-md bg-transparent px-1.5 py-0.5 text-[11px] font-medium text-text-primary outline-none"
            />
          </div>
          {!isAdding && (
            <button
              onClick={(e) => {
                e.stopPropagation()
                setNewGoalMonth(monthFilter === 'all' ? currentMonthKey : monthFilter)
                setIsAdding(true)
              }}
              className="text-xs font-bold text-terracotta-600 hover:text-terracotta-700 transition-colors"
            >
              + Nova Meta
            </button>
          )}
        </div>
      </div>

      {visibleGoals.length > 0 && (
        <div className="flex items-center gap-2 flex-wrap">
          <span className="px-2 py-1 rounded-md bg-terracotta-50 text-terracotta-700 text-[11px] font-semibold">
            🎯 {completedCount}/{visibleGoals.length} concluída(s)
          </span>
          <span className="px-2 py-1 rounded-md bg-nude-100 text-nude-600 text-[11px] font-medium tabular-nums">
            {formatBRL(totalSaved)} guardado de {formatBRL(totalTarget)}
          </span>
          {goalOperations.length > 0 && (
            <button
              type="button"
              onClick={() => setShowOps((v) => !v)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-border bg-surface text-[11px] font-medium text-text-secondary hover:border-accent/40 hover:text-accent transition-colors"
            >
              <History size={11} />
              {showOps ? 'Ocultar histórico' : `Operações (${visibleOps.length})`}
            </button>
          )}
        </div>
      )}

      {isAdding && (
        <div className="p-4 rounded-xl bg-white border border-terracotta-200 shadow-sm space-y-3 animate-in fade-in slide-in-from-top-2">
          <input
            autoFocus
            placeholder="Nome da meta (ex: Viagem, Reserva)"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-nude-50 border border-nude-200 rounded-lg focus:border-terracotta-400 outline-none"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              placeholder="Valor alvo (R$)"
              inputMode="decimal"
              value={newTarget}
              onChange={(e) => setNewTarget(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-nude-50 border border-nude-200 rounded-lg focus:border-terracotta-400 outline-none"
            />
            <label className="flex items-center gap-2 px-3 py-2 text-xs bg-nude-50 border border-nude-200 rounded-lg text-text-secondary">
              <Calendar size={13} className="shrink-0 text-text-tertiary" />
              <span className="shrink-0">Mês:</span>
              <input
                type="month"
                value={newGoalMonth}
                onChange={(e) => setNewGoalMonth(e.target.value)}
                className="w-full bg-transparent text-xs text-text-primary outline-none"
              />
            </label>
          </div>
          <div className="flex gap-2">
            <button
              onClick={handleAdd}
              className="flex-1 py-2 text-xs font-bold text-white bg-terracotta-500 rounded-lg hover:bg-terracotta-600 transition-colors"
            >
              Criar Meta
            </button>
            <button
              onClick={() => setIsAdding(false)}
              className="px-4 py-2 text-xs font-medium text-nude-600 bg-nude-100 rounded-lg hover:bg-nude-200 transition-colors"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      <div className="grid gap-3">
        {visibleGoals.length === 0 && !isAdding && (
          <div className="p-6 text-center rounded-xl border border-dashed border-nude-200 text-nude-400 text-sm">
            {goals.length === 0
              ? 'Nenhuma meta definida. Crie sua primeira meta para acompanhar mês a mês!'
              : 'Nenhuma meta encontrada para o mês selecionado.'}
          </div>
        )}

        {visibleGoals.map((goal) => {
          const percentage = Math.min(100, Math.round((goal.currentAmount / goal.targetAmount) * 100))
          const isComplete = goal.currentAmount >= goal.targetAmount
          const monthContrib = goalOperations
            .filter((op) => op.goalId === goal.id && (monthFilter === 'all' ? op.month === currentMonthKey : op.month === monthFilter))
            .reduce((s, op) => s + op.amount, 0)

          return (
            <div key={goal.id} className="p-4 rounded-xl bg-white/60 border border-nude-100 hover:border-nude-200 transition-all group">
              <div className="flex items-start justify-between mb-2">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className={`font-display font-medium ${isComplete ? 'text-emerald-600' : 'text-nude-800'}`}>
                      {goal.name}
                    </h4>
                    {goal.deadline && (
                      <span className="rounded-md bg-surface-muted border border-border px-1.5 py-0.5 text-[10px] font-medium text-text-secondary capitalize">
                        {formatMonthLabel(goal.deadline)}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-nude-500 mt-0.5 tabular-nums">
                    {formatBRL(goal.currentAmount)} de {formatBRL(goal.targetAmount)}
                    {monthContrib > 0 && ` · +${formatBRL(monthContrib)} em ${formatMonthLabel(monthFilter === 'all' ? currentMonthKey : monthFilter)}`}
                  </p>
                </div>
                <span className={`text-xs font-bold px-2 py-1 rounded-md tabular-nums ${
                  isComplete ? 'bg-emerald-100 text-emerald-700' : 'bg-nude-100 text-nude-600'
                }`}>
                  {percentage}%
                </span>
              </div>

              {isComplete && (
                <span className="inline-block mb-2 px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-700 text-[10px] font-bold">
                  🎉 Meta atingida!
                </span>
              )}

              {/* Barra de Progresso */}
              <div className="relative h-2 w-full bg-nude-100 rounded-full overflow-hidden mb-3">
                <div
                  className={`absolute left-0 top-0 h-full rounded-full transition-all duration-700 ease-out ${
                    isComplete ? 'bg-emerald-400' : 'bg-terracotta-400'
                  }`}
                  style={{ width: `${percentage}%` }}
                />
              </div>

              {/* Ações */}
              {contributingId === goal.id ? (
                <div className="space-y-2 animate-in fade-in slide-in-from-top-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      autoFocus
                      placeholder="Valor (R$)"
                      inputMode="decimal"
                      value={contributeAmount}
                      onChange={(e) => setContributeAmount(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          handleContribute(goal.id, contributeAmount)
                          setContributingId(null)
                          setContributeAmount('')
                          setContributeNote('')
                        }
                        if (e.key === 'Escape') {
                          setContributingId(null)
                          setContributeAmount('')
                          setContributeNote('')
                        }
                      }}
                      className="flex-1 min-w-[100px] px-2.5 py-1.5 text-xs bg-nude-50 border border-nude-200 rounded-md focus:border-terracotta-400 outline-none"
                    />
                    <input
                      type="month"
                      value={contributeMonth}
                      onChange={(e) => setContributeMonth(e.target.value || currentMonthKey)}
                      aria-label="Mês do aporte"
                      className="px-2 py-1.5 text-xs bg-nude-50 border border-nude-200 rounded-md outline-none"
                    />
                    <button
                      onClick={() => {
                        handleContribute(goal.id, contributeAmount)
                        setContributingId(null)
                        setContributeAmount('')
                        setContributeNote('')
                      }}
                      className="px-3 py-1.5 text-[10px] font-bold text-white bg-terracotta-500 rounded-md hover:bg-terracotta-600 transition-colors"
                    >
                      OK
                    </button>
                    <button
                      onClick={() => {
                        setContributingId(null)
                        setContributeAmount('')
                        setContributeNote('')
                      }}
                      className="px-3 py-1.5 text-[10px] font-medium text-nude-600 bg-nude-100 rounded-md hover:bg-nude-200 transition-colors"
                    >
                      ✕
                    </button>
                  </div>
                  <input
                    placeholder="Observação opcional (ex: sobra do mês)"
                    value={contributeNote}
                    onChange={(e) => setContributeNote(e.target.value)}
                    className="w-full px-2.5 py-1 text-[11px] bg-nude-50 border border-nude-200 rounded-md outline-none"
                  />
                </div>
              ) : (
                <div className="flex items-center gap-2 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity">
                  {!isComplete && (
                    <button
                      onClick={() => {
                        setContributingId(goal.id)
                        setContributeAmount('')
                        setContributeMonth(monthFilter === 'all' ? currentMonthKey : monthFilter)
                        setContributeNote('')
                      }}
                      className="flex-1 py-1.5 text-[10px] font-bold text-terracotta-600 bg-terracotta-50 rounded-md hover:bg-terracotta-100 transition-colors"
                    >
                      Registrar aporte
                    </button>
                  )}
                  <button
                    onClick={() => removeGoal(goal.id)}
                    className="px-3 py-1.5 text-[10px] font-medium text-red-500 bg-red-50 rounded-md hover:bg-red-100 transition-colors"
                  >
                    Excluir
                  </button>
                </div>
              )}
            </div>
          )
        })}
      </div>

      {/* Histórico mês a mês das operações de meta */}
      {showOps && opsByMonth.length > 0 && (
        <div className="rounded-xl border border-border bg-surface-muted/50 p-3.5 space-y-3">
          <p className="text-xs font-semibold text-text-primary flex items-center gap-1.5">
            <History size={13} className="text-accent" /> Operações em metas mês a mês
          </p>
          <div className="space-y-2.5">
            {opsByMonth.map((group) => (
              <div key={group.month} className="rounded-lg bg-surface border border-border/80 p-2.5 space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold capitalize text-text-primary">{formatMonthLabel(group.month)}</span>
                  <span className="font-bold text-success tabular-nums">+{formatBRL(group.total)}</span>
                </div>
                <ul className="space-y-1">
                  {group.items.map((op) => (
                    <li key={op.id} className="flex items-center justify-between text-[11px] text-text-secondary">
                      <span className="truncate">
                        {op.goalName}
                        {op.note ? ` · ${op.note}` : ''}
                      </span>
                      <span className="font-medium tabular-nums shrink-0">{formatBRL(op.amount)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
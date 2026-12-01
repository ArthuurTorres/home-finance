import { CalendarClock, CreditCard, Wallet } from 'lucide-react'
import { formatBRL } from '../../utils/finance'

interface SidebarFinancialSummaryProps {
  fixedTotal: number
  fixedCount: number
  cardsTotal: number
  cardsCount: number
  bankBalance: number
  variableTotal: number
  monthKey?: string
}

/**
 * Resumo financeiro da sidebar (aba Visão Geral).
 * Três linhas — saldo, fixas, cartões — e a sobra do mês como rodapé.
 */
export function SidebarFinancialSummary({
  fixedTotal,
  fixedCount,
  cardsTotal,
  cardsCount,
  bankBalance,
  variableTotal,
  monthKey,
}: SidebarFinancialSummaryProps) {
  const outflows = fixedTotal + cardsTotal + variableTotal
  const leftover = bankBalance - outflows
  const leftoverPositive = leftover >= 0

  const monthLabel = monthKey === 'all'
    ? 'Todos os meses'
    : (monthKey ? new Date(`${monthKey}-01T12:00:00`) : new Date())
        .toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
        .replace(' de ', '/')

  const rows = [
    {
      icon: <Wallet size={12} strokeWidth={2.5} />,
      label: 'Saldo em contas',
      sub: 'somando todos os bancos',
      value: bankBalance,
      iconWrap: bankBalance >= 0 ? 'bg-success/10 text-success' : 'bg-danger/10 text-danger',
      valueClass: bankBalance >= 0 ? 'text-success' : 'text-danger',
    },
    {
      icon: <CalendarClock size={12} strokeWidth={2.5} />,
      label: 'Despesas fixas',
      sub: `${fixedCount} conta${fixedCount !== 1 ? 's' : ''} fixa${fixedCount !== 1 ? 's' : ''}`,
      value: fixedTotal,
      iconWrap: 'bg-warning/10 text-warning',
      valueClass: 'text-text-primary',
    },
    {
      icon: <CreditCard size={12} strokeWidth={2.5} />,
      label: 'Fatura dos cartões',
      sub: `${cardsCount} ${cardsCount === 1 ? 'cartão' : 'cartões'}`,
      value: cardsTotal,
      iconWrap: 'bg-accent/10 text-accent',
      valueClass: 'text-text-primary',
    },
  ]

  return (
    <div className="relative overflow-hidden rounded-2xl border border-border/60 bg-surface shadow-[0_1px_2px_rgba(16,24,40,0.04),0_16px_32px_-24px_rgba(16,24,40,0.20)]">
      {/* Header */}
      <div className="flex items-baseline justify-between gap-2 px-3.5 pt-3.5 pb-2.5">
        <span className="text-[13px] font-medium tracking-tight text-text-primary">
          Este mês
        </span>
        <span className="text-[10.5px] capitalize text-text-tertiary">{monthLabel}</span>
      </div>

      {/* Linhas */}
      <ul className="px-2 pb-1.5">
        {rows.map((row, index) => (
          <li key={row.label} className="group relative">
            <div className="flex items-center gap-2.5 rounded-lg px-1.5 py-2 transition-colors duration-200 group-hover:bg-surface-hover/60">
              <span
                aria-hidden
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${row.iconWrap}`}
              >
                {row.icon}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12.5px] font-medium leading-tight tracking-tight text-text-primary">
                  {row.label}
                </span>
                <span className="mt-0.5 block truncate text-[10.5px] leading-none text-text-tertiary">
                  {row.sub}
                </span>
              </span>
              <span
                className={`shrink-0 whitespace-nowrap text-[14px] font-semibold tabular-nums tracking-tight ${row.valueClass}`}
              >
                {formatBRL(row.value)}
              </span>
            </div>
            {index < rows.length - 1 && (
              <span
                aria-hidden
                className="pointer-events-none absolute inset-x-2.5 bottom-0 h-px bg-border/30"
              />
            )}
          </li>
        ))}
      </ul>

      {/* Rodapé: sobra do mês */}
      <div
        className={`mt-0.5 flex items-center justify-between gap-2 border-t px-3.5 pt-2.5 pb-3 ${
          leftoverPositive ? 'border-border/50' : 'border-danger/20'
        }`}
      >
        <div className="min-w-0">
          <span className="block text-[11.5px] font-medium leading-tight tracking-tight text-text-secondary">
            {leftoverPositive ? 'Sobra do mês' : 'Falta no mês'}
          </span>
          <span className="mt-0.5 block truncate text-[9.5px] leading-none text-text-tertiary">
            saldo − (fixas + cartões + variáveis)
          </span>
        </div>
        <span
          className={`shrink-0 whitespace-nowrap text-[16px] font-semibold tabular-nums tracking-tight ${
            leftoverPositive ? 'text-success' : 'text-danger'
          }`}
        >
          {formatBRL(leftover)}
        </span>
      </div>
    </div>
  )
}
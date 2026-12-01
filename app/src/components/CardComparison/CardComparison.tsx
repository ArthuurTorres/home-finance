import { ArrowLeft, CreditCard as CreditCardIcon, Receipt, TrendingDown, TrendingUp } from 'lucide-react'
import { formatBRL } from '../../utils/finance'
import { CardArt } from '../CardArt/CardArt'
import type { CardSummaryItem } from '../CreditCardList/CreditCardList'

interface CardComparisonProps {
  summaries: CardSummaryItem[]
  onBack: () => void
}

/**
 * Comparativo lado a lado dos cartões selecionados.
 * Só compara métricas que existem no modelo (id, nome, cor, fatura,
 * lançamentos, fixas) — limite e vencimento não fazem parte de CreditCardDef.
 */
export function CardComparison({ summaries, onBack }: CardComparisonProps) {
  if (summaries.length < 2) return null

  const maxSpent = Math.max(...summaries.map((c) => c.totalSpent))
  const minSpent = Math.min(...summaries.map((c) => c.totalSpent))
  const totalSpent = summaries.reduce((sum, c) => sum + c.totalSpent, 0)

  const columns = summaries.length
  // Em telas estreitas a tabela rola na horizontal em vez de esmagar as colunas
  const gridTemplate = `minmax(120px, 1.1fr) repeat(${columns}, minmax(132px, 1fr))`

  const rows: Array<{
    label: string
    render: (card: CardSummaryItem) => React.ReactNode
    emphasis?: 'value' | 'plain'
  }> = [
    {
      label: 'Fatura atual',
      render: (card) => (
        <span
          className={`text-[15px] font-semibold tabular-nums tracking-tight ${
            card.totalSpent === maxSpent
              ? 'text-danger'
              : card.totalSpent === minSpent
                ? 'text-success'
                : 'text-text-primary'
          }`}
        >
          {formatBRL(card.totalSpent)}
        </span>
      ),
    },
    {
      label: 'Lançamentos',
      render: (card) => (
        <span className="text-[13px] font-medium tabular-nums text-text-primary">
          {card.transactionCount}
        </span>
      ),
    },
    {
      label: 'Despesas fixas',
      render: (card) => (
        <span className="text-[13px] font-medium tabular-nums text-text-primary">
          {card.fixedCount}
        </span>
      ),
    },
    {
      label: 'Ticket médio',
      render: (card) => (
        <span className="text-[13px] font-medium tabular-nums text-text-primary">
          {card.transactionCount > 0 ? formatBRL(card.totalSpent / card.transactionCount) : '—'}
        </span>
      ),
    },
    {
      label: 'Limite',
      render: (card) => (
        <span className="text-[13px] font-medium tabular-nums text-text-primary">
          {card.limitCents && card.limitCents > 0 ? formatBRL(card.limitCents) : '—'}
        </span>
      ),
    },
    {
      label: 'Fechamento / Vencimento',
      render: (card) => (
        <span className="text-[12px] tabular-nums text-text-secondary">
          {card.closingDay || card.dueDay
            ? `${card.closingDay ? `Fecha ${card.closingDay}` : ''}${card.closingDay && card.dueDay ? ' · ' : ''}${card.dueDay ? `Vence ${card.dueDay}` : ''}`
            : '—'}
        </span>
      ),
    },
    {
      label: 'Cor',
      render: (card) => (
        <span className="flex items-center gap-1.5">
          <span
            className="inline-block h-3.5 w-3.5 rounded-full ring-1 ring-black/10"
            style={{ backgroundColor: card.color }}
          />
          <span className="font-mono text-[11px] uppercase tracking-tight text-text-tertiary">
            {card.color}
          </span>
        </span>
      ),
    },
  ]

  return (
    <div className="animate-scale-in space-y-5">
      {/* Voltar */}
      <button
        type="button"
        onClick={onBack}
        className="group flex items-center gap-2 rounded-lg px-1 py-1 text-sm font-medium text-text-secondary transition-colors hover:text-accent focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none"
      >
        <ArrowLeft size={15} strokeWidth={2} className="transition-transform group-hover:-translate-x-0.5" />
        Voltar para galeria
      </button>

      {/* Cabeçalho */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent/10">
            <CreditCardIcon size={16} className="text-accent" strokeWidth={2.5} />
          </span>
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-text-primary">
              Comparando {summaries.length} cartões
            </h1>
            <p className="text-xs text-text-tertiary">
              Soma das faturas: <span className="font-medium tabular-nums text-text-secondary">{formatBRL(totalSpent)}</span>
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-text-tertiary">
          <span className="flex items-center gap-1">
            <TrendingUp size={12} strokeWidth={2.5} className="text-danger" />
            maior gasto
          </span>
          <span className="flex items-center gap-1">
            <TrendingDown size={12} strokeWidth={2.5} className="text-success" />
            menor gasto
          </span>
        </div>
      </div>

      {/* Tabela comparativa */}
      <div className="overflow-x-auto rounded-2xl border border-border/60 bg-surface shadow-[0_1px_2px_rgba(16,24,40,0.04),0_16px_32px_-24px_rgba(16,24,40,0.20)]">
        <div className="min-w-[420px] divide-y divide-border/60">
          {/* Linha de topo: miniaturas + nomes */}
          <div
            className="grid items-end gap-3 px-4 pt-4 pb-3"
            style={{ gridTemplateColumns: gridTemplate }}
          >
            <div aria-hidden />
            {summaries.map((card, index) => (
              <div
                key={card.id}
                className="animate-card-stagger flex flex-col gap-2"
                style={{ animationDelay: `${index * 60}ms` }}
              >
                <div
                  className="w-full max-w-[180px] overflow-hidden rounded-xl"
                  style={{ boxShadow: `0 10px 24px -14px ${card.color}77` }}
                >
                  <CardArt card={card} />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-semibold tracking-tight text-text-primary">
                    {card.name}
                  </p>
                  <p className="mt-0.5 flex items-center gap-1 text-[11px] text-text-tertiary">
                    <Receipt size={9} strokeWidth={2} />
                    {card.transactionCount} lançamento{card.transactionCount !== 1 ? 's' : ''}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {/* Linhas de métricas */}
          {rows.map((row) => (
            <div
              key={row.label}
              className="grid items-center gap-3 px-4 py-3 transition-colors hover:bg-surface-muted/40"
              style={{ gridTemplateColumns: gridTemplate }}
            >
              <p className="text-[11px] uppercase tracking-wide text-text-tertiary">{row.label}</p>
              {summaries.map((card) => (
                <div key={card.id} className="tabular-nums">
                  {row.render(card)}
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>

      <p className="px-1 text-[11px] leading-relaxed text-text-tertiary">
        Você pode editar limite, fechamento e vencimento de cada cartão em Gerenciar cartões.
      </p>
    </div>
  )
}
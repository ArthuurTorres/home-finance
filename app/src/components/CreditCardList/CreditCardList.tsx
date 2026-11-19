import { CreditCard as CreditCardIcon, Receipt } from 'lucide-react'
import type { CreditCardDef } from '../../utils/finance'
import { formatBRL } from '../../utils/finance'

export interface CardSummaryItem extends CreditCardDef {
  totalSpent: number
  fixedCount: number
  transactionCount: number
}

interface CreditCardListProps {
  cards: CardSummaryItem[]
  activeCardId: string | null
  onSelect: (id: string | null) => void
  onShowAll: () => void
}

export function CreditCardList({ cards, activeCardId, onSelect, onShowAll }: CreditCardListProps) {
  const total = cards.reduce((sum, c) => sum + c.totalSpent, 0)

  return (
    <div className="relative overflow-hidden rounded-2xl border border-border/60 bg-surface shadow-[0_1px_2px_rgba(16,24,40,0.04),0_16px_32px_-24px_rgba(16,24,40,0.20)]">
      <div className="flex items-center justify-between gap-2 px-3.5 pt-3 pb-2">
        <div className="flex items-center gap-2">
          <span className="flex h-5 w-5 items-center justify-center rounded-md bg-accent/10">
            <CreditCardIcon size={12} className="text-accent" strokeWidth={2.5} />
          </span>
          <span className="text-[13px] font-medium tracking-tight text-text-primary">
            Cartões de crédito
          </span>
        </div>
        <button
          type="button"
          onClick={onShowAll}
          className={`-mr-1 rounded-md px-1.5 py-0.5 text-[11px] transition-colors ${
            activeCardId === null
              ? 'font-medium text-accent'
              : 'text-text-tertiary hover:text-text-secondary'
          }`}
        >
          Ver todos
        </button>
      </div>

      {cards.length === 0 ? (
        <div className="flex flex-col items-center justify-center px-3.5 pt-3 pb-6 text-center">
          <span className="mb-2 flex h-9 w-9 items-center justify-center rounded-full bg-surface-muted">
            <CreditCardIcon size={16} className="text-text-tertiary/50" strokeWidth={1.5} />
          </span>
          <p className="text-[12px] text-text-tertiary">Nenhum cartão cadastrado.</p>
        </div>
      ) : (
        <div className="px-2 pb-1.5">
          <ul className="overflow-hidden rounded-xl bg-surface-muted/40">
            {cards.map((card, index) => {
              const isActive = activeCardId === card.id
              const isLast = index === cards.length - 1

              return (
                <li key={card.id} className="group relative">
                  <button
                    type="button"
                    onClick={() => onSelect(isActive ? null : card.id)}
                    title={`${card.name} — ${card.transactionCount} lançamento${card.transactionCount !== 1 ? 's' : ''}, ${card.fixedCount} fixa${card.fixedCount !== 1 ? 's' : ''}`}
                    className={`relative flex w-full items-center gap-2.5 px-2.5 py-2.5 text-left transition-colors ${
                      isActive ? 'bg-accent/[0.06]' : 'group-hover:bg-surface-muted/60'
                    }`}
                  >
                    <span
                      aria-hidden
                      className="relative flex h-[26px] w-[38px] shrink-0 items-center justify-center overflow-hidden rounded-[6px] ring-1 ring-inset ring-black/[0.10] shadow-[inset_0_1px_0_rgba(255,255,255,0.25)]"
                      style={{
                        backgroundImage: `linear-gradient(145deg, ${card.color} 0%, ${card.color}d9 62%, ${card.color}b3 100%)`,
                      }}
                    >
                      <span className="absolute top-[6px] left-[6px] h-[7px] w-[9px] rounded-[2px] bg-white/35" />
                      <span className="absolute right-[6px] bottom-[6px] h-[2px] w-[13px] rounded-full bg-white/45" />
                    </span>

                    <span className="min-w-0 flex-1">
                      <span
                        className={`block truncate text-[13.5px] leading-5 tracking-tight ${
                          isActive ? 'font-semibold text-accent' : 'font-medium text-text-primary'
                        }`}
                      >
                        {card.name}
                      </span>
                      <span className="mt-0.5 flex items-center gap-1 text-[11px] leading-4 text-text-tertiary">
                        <Receipt size={10} strokeWidth={2} />
                        {card.transactionCount} lançamento{card.transactionCount !== 1 ? 's' : ''}
                        {card.fixedCount > 0 && (
                          <>
                            <span aria-hidden className="text-text-tertiary/40">
                              ·
                            </span>
                            {card.fixedCount} fixa{card.fixedCount !== 1 ? 's' : ''}
                          </>
                        )}
                      </span>
                    </span>

                    <span
                      className={`shrink-0 text-[14.5px] font-semibold leading-5 tabular-nums tracking-tight ${
                        isActive ? 'text-accent' : 'text-text-primary'
                      }`}
                    >
                      {formatBRL(card.totalSpent)}
                    </span>
                  </button>

                  {!isLast && (
                    <span
                      aria-hidden
                      className="pointer-events-none absolute inset-x-2.5 bottom-0 h-px bg-border/50"
                    />
                  )}
                </li>
              )
            })}
          </ul>

          <div className="mt-1 flex items-baseline justify-between border-t border-dashed border-border/70 px-2.5 pt-2.5 pb-1">
            <span className="text-[12px] tracking-tight text-text-secondary">Fatura total</span>
            <span className="text-[16px] font-semibold tabular-nums tracking-tight text-text-primary">
              {formatBRL(total)}
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
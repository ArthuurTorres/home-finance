import { ArrowRight, Check, CreditCard as CreditCardIcon, GitCompareArrows, Plus, Receipt } from 'lucide-react'
import { formatBRL } from '../../utils/finance'
import { CardArt } from '../CardArt/CardArt'
import type { CardSummaryItem } from '../CreditCardList/CreditCardList'

interface SidebarCardsSummaryProps {
  cards: CardSummaryItem[]
  selectedCardIds: string[]
  onToggle: (id: string) => void
  onOpenCard: (id: string) => void
  onCompare: () => void
  onShowGallery: () => void
  onManage: () => void
}

/**
 * Painel compacto de cartões para a sidebar (aba "Cartões").
 * Seleção múltipla via checkbox; 1 selecionado abre o painel individual,
 * 2+ habilitam o comparativo.
 */
export function SidebarCardsSummary({
  cards,
  selectedCardIds,
  onToggle,
  onOpenCard,
  onCompare,
  onShowGallery,
  onManage,
}: SidebarCardsSummaryProps) {
  const total = cards.reduce((sum, c) => sum + c.totalSpent, 0)
  const selectedCount = selectedCardIds.length

  return (
    <div className="relative overflow-hidden rounded-2xl border border-border/60 bg-surface shadow-[0_1px_2px_rgba(16,24,40,0.04),0_16px_32px_-24px_rgba(16,24,40,0.20)]">
      {/* Header: total como número protagonista */}
      <div className="flex items-start justify-between gap-2 px-3.5 pt-3.5 pb-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-5 w-5 items-center justify-center rounded-md bg-accent/10">
              <CreditCardIcon size={12} className="text-accent" strokeWidth={2.5} />
            </span>
            <span className="text-[12px] font-medium tracking-tight text-text-secondary">
              Meus cartões
            </span>
          </div>
          {cards.length > 0 && (
            <p className="mt-1.5 text-[20px] font-semibold leading-none tabular-nums tracking-tight text-text-primary">
              {formatBRL(total)}
            </p>
          )}
          {cards.length > 0 && (
            <p className="mt-1 text-[10.5px] leading-none text-text-tertiary">
              fatura total · {cards.length} cartão{cards.length !== 1 ? 'ões' : ''}
            </p>
          )}
        </div>
        {cards.length > 0 && (
          <button
            type="button"
            onClick={onShowGallery}
            className="-mr-1 shrink-0 rounded-md px-1.5 py-0.5 text-[11px] text-text-tertiary transition-colors hover:text-accent focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none"
          >
            Galeria
          </button>
        )}
      </div>

      {cards.length === 0 ? (
        <div className="flex flex-col items-center justify-center px-3.5 pt-3 pb-5 text-center">
          <span className="mb-2 flex h-9 w-9 items-center justify-center rounded-full bg-surface-muted">
            <CreditCardIcon size={16} className="text-text-tertiary/50" strokeWidth={1.5} />
          </span>
          <p className="text-[12px] text-text-tertiary">Nenhum cartão cadastrado.</p>
          <button
            type="button"
            onClick={onManage}
            className="mt-2.5 inline-flex items-center gap-1 rounded-lg bg-surface-muted px-2.5 py-1.5 text-[11px] font-medium text-text-secondary transition-colors hover:bg-border/40 hover:text-accent"
          >
            <Plus size={11} strokeWidth={2.5} />
            Gerenciar cartões
          </button>
        </div>
      ) : (
        <div className="px-2 pb-1.5">
          <ul className="overflow-hidden rounded-xl bg-surface-muted/40">
            {cards.map((card, index) => {
              const isSelected = selectedCardIds.includes(card.id)
              const isLast = index === cards.length - 1

              return (
                <li key={card.id} className="group relative">
                  <div
                    className={`relative flex w-full items-center gap-2.5 px-2.5 py-2 transition-colors duration-200 ${
                      isSelected ? 'bg-accent/[0.05]' : 'group-hover:bg-surface/70'
                    }`}
                  >
                    {/* Barra accent à esquerda quando selecionado */}
                    <span
                      aria-hidden
                      className={`absolute inset-y-1.5 left-0 w-[2.5px] rounded-r-full bg-accent transition-all duration-200 ${
                        isSelected ? 'scale-y-100 opacity-100' : 'scale-y-0 opacity-0'
                      }`}
                    />

                    {/* Checkbox de seleção múltipla */}
                    <button
                      type="button"
                      onClick={() => onToggle(card.id)}
                      aria-pressed={isSelected}
                      aria-label={`${isSelected ? 'Remover seleção do' : 'Selecionar'} cartão ${card.name}`}
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-all duration-200 hover:scale-110 focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none ${
                        isSelected
                          ? 'border-accent bg-accent text-white'
                          : 'border-border-strong bg-surface text-transparent hover:border-accent/60'
                      }`}
                    >
                      <Check size={9} strokeWidth={3} aria-hidden />
                    </button>

                    {/* Corpo clicável: abre o painel individual */}
                    <button
                      type="button"
                      onClick={() => onOpenCard(card.id)}
                      title={`Abrir painel de ${card.name} — ${formatBRL(card.totalSpent)}`}
                      className="flex min-w-0 flex-1 items-center gap-2.5 rounded-md pl-0.5 text-left focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none"
                    >
                      <span
                        className={`w-[68px] shrink-0 overflow-hidden rounded-md transition-all duration-200 ${
                          isSelected ? 'ring-2 ring-accent/70' : 'ring-1 ring-black/[0.06] group-hover:ring-black/[0.12]'
                        }`}
                        style={{ boxShadow: `0 6px 14px -8px ${card.color}66` }}
                      >
                        <CardArt card={card} variant="mini" />
                      </span>

                      <span className="min-w-0 flex-1">
                        <span
                          className={`block truncate text-[13px] font-medium leading-tight tracking-tight ${
                            isSelected ? 'text-accent' : 'text-text-primary'
                          }`}
                        >
                          {card.name}
                        </span>
                        <span className="mt-1 flex items-center gap-1.5 text-[10.5px] leading-none text-text-tertiary">
                          <Receipt size={9} strokeWidth={2} className="shrink-0" />
                          <span className="truncate">{card.transactionCount} lanç.</span>
                          {card.fixedCount > 0 && (
                            <>
                              <span aria-hidden className="text-border">·</span>
                              <span className="truncate">
                                {card.fixedCount} fixa{card.fixedCount !== 1 ? 's' : ''}
                              </span>
                            </>
                          )}
                        </span>
                      </span>

                      <span
                        className={`shrink-0 text-[14px] font-semibold tabular-nums tracking-tight ${
                          isSelected ? 'text-accent' : 'text-text-primary'
                        }`}
                      >
                        {formatBRL(card.totalSpent)}
                      </span>
                    </button>
                  </div>

                  {!isLast && (
                    <span
                      aria-hidden
                      className="pointer-events-none absolute inset-x-2.5 bottom-0 h-px bg-border/30"
                    />
                  )}
                </li>
              )
            })}
          </ul>

          {/* Ações: comparar (2+) / galeria */}
          {selectedCount >= 2 ? (
            <button
              type="button"
              onClick={onCompare}
              className="mt-1.5 flex w-full items-center justify-center gap-1.5 rounded-lg bg-accent py-2 text-[11.5px] font-semibold text-white shadow-sm shadow-accent/20 transition-all hover:bg-accent-hover active:scale-[0.98]"
            >
              <GitCompareArrows size={12} strokeWidth={2.5} />
              Comparar {selectedCount} cartões
            </button>
          ) : (
            <button
              type="button"
              onClick={onShowGallery}
              className="mt-1.5 flex w-full items-center justify-center gap-1.5 rounded-lg bg-surface-muted/70 py-2 text-[11.5px] font-medium text-text-secondary transition-colors hover:bg-border/40 hover:text-accent"
            >
              Ver todos na galeria
              <ArrowRight size={11} strokeWidth={2.5} />
            </button>
          )}
        </div>
      )}
    </div>
  )
}
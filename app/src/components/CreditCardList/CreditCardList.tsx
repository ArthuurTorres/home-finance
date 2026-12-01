import { useState } from 'react'
import { ArrowUpRight, Check, CheckSquare, CreditCard as CreditCardIcon, GitCompareArrows, Plus, Receipt, X } from 'lucide-react'
import { useExpenseStore } from '../../store/useExpenseStore'
import type { CreditCardDef } from '../../utils/finance'
import { formatBRL, resolveCardBankId } from '../../utils/finance'
import { CardArt } from '../CardArt/CardArt'

export interface CardSummaryItem extends CreditCardDef {
  totalSpent: number
  fixedCount: number
  transactionCount: number
}

interface CreditCardListProps {
  cards: CardSummaryItem[]
  selectedCardIds: string[]
  onToggle: (id: string) => void
  onOpenCard: (id: string) => void
  onCompare: () => void
  onShowAll: () => void
  onManage?: () => void
}

/**
 * Galeria de cartões:
 * - Modo normal: clicar no cartão abre o painel/fatura diretamente.
 * - Modo seleção (botão "Selecionar" no topo): clicar marca/desmarca cartões para comparar.
 */
export function CreditCardList({
  cards,
  selectedCardIds,
  onToggle,
  onOpenCard,
  onCompare,
  onShowAll,
  onManage,
}: CreditCardListProps) {
  const banks = useExpenseStore((s) => s.banks)
  const [selectionMode, setSelectionMode] = useState(false)
  const selectedCount = selectedCardIds.length
  const isSelecting = selectionMode || selectedCount > 0

  if (cards.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-border/80 bg-gradient-to-b from-surface to-surface-muted/40 px-6 py-20 text-center">
        <span className="mb-4 flex h-20 w-20 items-center justify-center rounded-2xl bg-surface shadow-[0_8px_24px_-16px_rgba(16,24,40,0.3)] ring-1 ring-border/60">
          <CreditCardIcon size={32} className="text-text-tertiary/40" strokeWidth={1.4} />
        </span>
        <p className="text-base font-semibold tracking-tight text-text-primary">
          Seus cartões vão morar aqui
        </p>
        <p className="mt-1.5 max-w-xs text-[13px] leading-relaxed text-text-secondary">
          Cadastre um cartão para acompanhar a fatura, os lançamentos e comparar gastos lado a lado.
        </p>
        {onManage && (
          <button
            type="button"
            onClick={onManage}
            className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-accent px-4 py-2 text-[13px] font-semibold text-white shadow-lg shadow-accent/25 transition-all hover:bg-accent-hover hover:shadow-xl hover:shadow-accent/30 focus-visible:ring-2 focus-visible:ring-white/50 focus-visible:outline-none active:scale-[0.98]"
          >
            <Plus size={14} strokeWidth={2.5} />
            Gerenciar cartões
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-text-primary">Meus cartões</h2>
          <p className="text-xs text-text-tertiary">
            {isSelecting
              ? 'Selecione 2 ou mais cartões para comparar faturas'
              : 'Clique em um cartão para abrir a fatura ou use Selecionar para comparar'}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {cards.length >= 2 && (
            isSelecting ? (
              <button
                type="button"
                onClick={() => {
                  setSelectionMode(false)
                  onShowAll()
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-2 text-xs font-semibold text-text-secondary transition-colors hover:border-danger/40 hover:text-danger"
              >
                <X size={13} strokeWidth={2.5} />
                Cancelar
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setSelectionMode(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-2 text-xs font-semibold text-text-secondary transition-colors hover:border-accent/40 hover:text-accent"
              >
                <CheckSquare size={13} strokeWidth={2.2} />
                Selecionar
              </button>
            )
          )}
          {onManage && (
            <button
              type="button"
              onClick={onManage}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-2 text-xs font-semibold text-text-secondary transition-colors hover:border-accent/40 hover:text-accent"
            >
              <Plus size={13} strokeWidth={2.5} />
              Gerenciar cartões
            </button>
          )}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-[repeat(auto-fill,minmax(168px,196px))] sm:gap-5">
        {cards.map((card, index) => {
          const isSelected = selectedCardIds.includes(card.id)

          return (
            <div
              key={card.id}
              className="animate-card-stagger"
              style={{ animationDelay: `${index * 60}ms` }}
            >
              <button
                type="button"
                onClick={() => (isSelecting ? onToggle(card.id) : onOpenCard(card.id))}
                aria-pressed={isSelecting ? isSelected : undefined}
                aria-label={`Cartão ${card.name} — ${formatBRL(card.totalSpent)}`}
                className="group block w-full cursor-pointer rounded-2xl text-left transition-transform duration-200 ease-out hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:ring-offset-2"
              >
                {/* O cartão é o elemento: aqui não há moldura */}
                <span
                  className={`card-art-tile relative block ${isSelected ? 'is-selected' : ''}`}
                  style={{ ['--card-glow' as string]: `${card.color}66` }}
                >
                  <span
                    className={`card-art-surface block overflow-hidden rounded-xl transition-shadow duration-300 ease-out ${
                      isSelected
                        ? 'ring-2 ring-accent ring-offset-2 ring-offset-surface'
                        : 'ring-1 ring-black/[0.06]'
                    }`}
                  >
                    <CardArt card={card} />
                  </span>

                  {/* Overlay "Abrir" no hover no modo normal */}
                  {!isSelecting && (
                    <span className="pointer-events-none absolute inset-0 flex items-end justify-end p-2.5 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                      <span className="inline-flex items-center gap-1 rounded-full bg-text-primary/85 px-2.5 py-1 text-[10.5px] font-semibold text-white backdrop-blur-sm">
                        Abrir
                        <ArrowUpRight size={11} strokeWidth={2.5} />
                      </span>
                    </span>
                  )}

                  {/* Check circular visível apenas no modo de seleção */}
                  {isSelecting && (
                    <span
                      aria-hidden
                      className={`pointer-events-none absolute -top-1.5 -right-1.5 flex h-6 w-6 items-center justify-center rounded-full border-2 transition-all duration-200 ease-out ${
                        isSelected
                          ? 'scale-100 border-accent bg-accent text-white opacity-100 shadow-md shadow-accent/30'
                          : 'scale-90 border-white bg-white/90 text-transparent opacity-100 shadow-sm backdrop-blur-sm'
                      }`}
                    >
                      <Check size={12} strokeWidth={3.5} />
                    </span>
                  )}
                </span>

                {/* Tipografia limpa abaixo do cartão */}
                <span className="mt-2.5 block px-0.5">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="min-w-0 truncate text-[13px] font-medium leading-tight tracking-tight text-text-primary">
                      {card.name}
                    </span>
                    <span className="shrink-0 text-[15px] font-semibold leading-none tabular-nums tracking-tight text-text-primary">
                      {formatBRL(card.totalSpent)}
                    </span>
                  </span>
                  <span className="mt-1.5 flex items-center gap-1 text-[11px] leading-none text-text-tertiary">
                    <Receipt size={9.5} strokeWidth={2} className="shrink-0" />
                    {card.transactionCount} lançamento{card.transactionCount !== 1 ? 's' : ''}
                    {card.fixedCount > 0 && (
                      <>
                        <span aria-hidden className="px-0.5 text-border-strong">·</span>
                        {card.fixedCount} fixa{card.fixedCount !== 1 ? 's' : ''}
                      </>
                    )}
                  </span>
                  {(() => {
                    const resolvedId = resolveCardBankId(card, banks)
                    const linkedBank = resolvedId ? banks.find((b) => b.id === resolvedId) : undefined
                    if (!linkedBank) return null
                    return (
                      <span className="mt-1.5 inline-flex items-center gap-1 text-[10.5px] font-medium text-text-secondary">
                        <span
                          className="h-1.5 w-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: linkedBank.color }}
                        />
                        Conta: {linkedBank.name}
                      </span>
                    )
                  })()}
                  {card.limitCents && card.limitCents > 0 && (
                    <span className="mt-2 block">
                      <span className="block h-1 w-full overflow-hidden rounded-full bg-surface-muted">
                        <span
                          className={`block h-full rounded-full ${
                            card.totalSpent >= card.limitCents ? 'bg-danger' : 'bg-accent'
                          }`}
                          style={{ width: `${Math.min(100, (card.totalSpent / card.limitCents) * 100)}%` }}
                        />
                      </span>
                      <span className="mt-1 block text-[10px] tabular-nums text-text-tertiary">
                        {Math.min(100, Math.round((card.totalSpent / card.limitCents) * 100))}% de {formatBRL(card.limitCents)}
                      </span>
                    </span>
                  )}
                </span>
              </button>
            </div>
          )
        })}
      </div>

      {/* Botão flutuante de comparação */}
      {selectedCount >= 2 && (
        <div className="pointer-events-none sticky bottom-4 z-20 flex justify-center">
          <button
            type="button"
            onClick={onCompare}
            className="pointer-events-auto inline-flex animate-scale-in items-center gap-2 rounded-full bg-accent px-5 py-2.5 text-[13px] font-semibold text-white shadow-lg shadow-accent/30 transition-all duration-200 hover:bg-accent-hover hover:shadow-xl hover:shadow-accent/40 focus-visible:ring-2 focus-visible:ring-white/50 focus-visible:outline-none active:scale-[0.97]"
          >
            <GitCompareArrows size={15} strokeWidth={2.5} />
            Comparar {selectedCount} cartões
          </button>
        </div>
      )}

      {isSelecting && selectedCount < 2 && (
        <p className="text-center text-[11.5px] text-text-tertiary">
          {selectedCount === 0
            ? 'Toque nos cartões que deseja comparar.'
            : 'Selecione mais um cartão para liberar a comparação.'}
        </p>
      )}
    </div>
  )
}
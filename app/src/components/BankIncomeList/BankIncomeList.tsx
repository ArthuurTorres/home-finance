import { Landmark, TrendingDown, TrendingUp, Wallet } from 'lucide-react'
import type { Bank, BankSummary } from '../../utils/finance'
import { formatBRL } from '../../utils/finance'

interface BankIncomeListProps {
  banks: Bank[]
  summaries: BankSummary[]
  onManage?: () => void
}

/**
 * "Minhas contas" — painel da sidebar (aba Visão Geral).
 * Bloco 1: bancos de verdade (avatar de cor, saldo, movimentações).
 * Bloco 2: linha "Sem conta (dinheiro/PIX)", à parte, só quando existe valor —
 * nunca apresentada como se fosse um banco.
 */
export function BankIncomeList({ banks, summaries, onManage }: BankIncomeListProps) {
  const realBanks = summaries.filter((s) => s.bank.id !== 'no-bank')
  const noBank = summaries.find((s) => s.bank.id === 'no-bank')

  const accountsBalance = realBanks.reduce((sum, s) => sum + s.balance, 0)
  const positiveTotal = realBanks.reduce((sum, s) => sum + Math.max(0, s.balance), 0)

  const isEmpty = realBanks.length === 0 && !noBank

  return (
    <div className="relative overflow-hidden rounded-2xl border border-border/60 bg-surface shadow-[0_1px_2px_rgba(16,24,40,0.04),0_16px_32px_-24px_rgba(16,24,40,0.20)]">
      <div className="flex items-center justify-between gap-2 px-3.5 pt-3 pb-2">
        <div className="flex items-center gap-2">
          <span className="flex h-5 w-5 items-center justify-center rounded-md bg-success/10">
            <Landmark size={12} className="text-success" strokeWidth={2.5} />
          </span>
          <span className="text-[13px] font-medium tracking-tight text-text-primary">
            Minhas contas
          </span>
        </div>
        {onManage && banks.length > 0 && (
          <button
            type="button"
            onClick={onManage}
            className="-mr-1 rounded-md px-1.5 py-0.5 text-[11px] text-text-tertiary transition-colors hover:text-accent"
          >
            Gerenciar
          </button>
        )}
      </div>

      {isEmpty ? (
        <div className="flex flex-col items-center justify-center px-3.5 pt-3 pb-6 text-center">
          <span className="mb-2 flex h-9 w-9 items-center justify-center rounded-full bg-surface-muted">
            <Landmark size={16} className="text-text-tertiary/50" strokeWidth={1.5} />
          </span>
          <p className="text-[12px] text-text-tertiary">Nenhum banco cadastrado.</p>
        </div>
      ) : (
        <div className="px-2 pb-1.5">
          {/* Bloco 1 — contas de verdade */}
          {realBanks.length > 0 && (
            <ul className="overflow-hidden rounded-xl bg-surface-muted/40">
              {realBanks.map((item, index) => {
                const negative = item.balance < 0
                const share =
                  positiveTotal > 0 && item.balance > 0 ? item.balance / positiveTotal : 0
                const isLast = index === realBanks.length - 1

                return (
                  <li key={item.bank.id} className="group relative">
                    <button
                      type="button"
                      onClick={onManage}
                      className="flex w-full cursor-pointer items-center gap-2.5 px-2.5 py-2.5 text-left transition-colors group-hover:bg-surface/70 focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none"
                      title={`${item.bank.name} — saldo ${formatBRL(item.balance)} · entradas ${formatBRL(item.total)} · abrir gerenciador`}
                    >
                      <span
                        aria-hidden
                        className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-[7px] text-[11px] font-semibold"
                        style={{
                          backgroundColor: `${item.bank.color}1f`,
                          boxShadow: `inset 0 0 0 1px ${item.bank.color}33`,
                          color: item.bank.color,
                        }}
                      >
                        {item.bank.name.trim().charAt(0).toUpperCase()}
                      </span>

                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13.5px] font-medium leading-[18px] tracking-tight text-text-primary">
                          {item.bank.name}
                        </span>
                        <span className="flex items-center gap-1 text-[11px] leading-4 text-text-tertiary">
                          {item.balance === 0 ? (
                            <Landmark size={10} strokeWidth={2} />
                          ) : negative ? (
                            <TrendingDown size={10} strokeWidth={2} className="text-danger/60" />
                          ) : (
                            <TrendingUp size={10} strokeWidth={2} className="text-success/60" />
                          )}
                          {item.transactions === 0
                            ? 'Sem movimentos'
                            : `${item.transactions} movimenta${item.transactions !== 1 ? 'ções' : 'ção'}`}
                          {share > 0 && (
                            <>
                              <span aria-hidden className="text-text-tertiary/40">
                                ·
                              </span>
                              {Math.round(share * 100)}%
                            </>
                          )}
                        </span>
                      </span>

                      <span
                        className={`shrink-0 text-[14.5px] font-semibold leading-[18px] tabular-nums tracking-tight ${
                          negative
                            ? 'text-danger'
                            : item.balance === 0
                              ? 'text-text-tertiary'
                              : 'text-text-primary'
                        }`}
                      >
                        {formatBRL(item.balance)}
                      </span>
                    </button>

                    {(!isLast || noBank) && (
                      <span
                        aria-hidden
                        className="pointer-events-none absolute inset-x-2.5 bottom-0 h-px bg-border/50"
                      />
                    )}
                  </li>
                )
              })}
            </ul>
          )}

          {/* Bloco 2 — "Sem conta": distinto, só quando existe */}
          {noBank && (
            <div
              className={`mt-2 flex items-center gap-2.5 rounded-xl border border-border/40 bg-surface-muted/70 px-2.5 py-2.5 ${
                realBanks.length === 0 ? 'mt-0' : ''
              }`}
              title="Lançamentos feitos direto na conta, sem banco cadastrado"
            >
              <span
                aria-hidden
                className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-[7px] bg-border/40 text-text-tertiary"
              >
                <Wallet size={12} strokeWidth={2} />
              </span>

              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12.5px] font-medium leading-[18px] tracking-tight text-text-secondary">
                  Sem conta <span className="font-normal text-text-tertiary">(dinheiro/PIX)</span>
                </span>
                <span className="block truncate text-[10.5px] leading-4 text-text-tertiary">
                  Lançamentos direto na conta, sem banco cadastrado
                </span>
              </span>

              <span
                className={`shrink-0 text-[13.5px] font-semibold leading-[18px] tabular-nums tracking-tight ${
                  noBank.balance < 0 ? 'text-danger' : 'text-text-secondary'
                }`}
              >
                {formatBRL(noBank.balance)}
              </span>
            </div>
          )}

          {/* Rodapé: saldo apenas das contas de verdade */}
          <div className="mt-1 flex items-baseline justify-between border-t border-dashed border-border/70 px-2.5 pt-2.5 pb-1">
            <span className="text-[12px] tracking-tight text-text-secondary">Saldo nas contas</span>
            <span
              className={`text-[16px] font-semibold tabular-nums tracking-tight ${
                accountsBalance < 0 ? 'text-danger' : 'text-text-primary'
              }`}
            >
              {formatBRL(accountsBalance)}
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
import { useEffect, useMemo, useState } from 'react'
import { ArrowUpRight, CreditCard, Landmark, Link2, Plus, TrendingDown, TrendingUp, Wallet } from 'lucide-react'
import { useExpenseStore } from '../../store/useExpenseStore'
import { formatBRL, getBankSummary, getCardsForBank, resolveCardBankId } from '../../utils/finance'
import { CardArt } from '../CardArt/CardArt'

const PALETTE = [
  '#18181b', '#8B5CF6', '#F97316', '#EF4444', '#3B82F6',
  '#EAB308', '#14B8A6', '#EC4899', '#22C55E', '#06B6D4',
]

interface BankOverviewProps {
  onManage?: () => void
  onOpenCard?: (cardId: string) => void
}

export function BankOverview({ onManage, onOpenCard }: BankOverviewProps) {
  const banks = useExpenseStore((s) => s.banks)
  const cards = useExpenseStore((s) => s.cards)
  const addBank = useExpenseStore((s) => s.addBank)
  const updateBank = useExpenseStore((s) => s.updateBank)
  const removeBank = useExpenseStore((s) => s.removeBank)
  const addCard = useExpenseStore((s) => s.addCard)
  const updateCard = useExpenseStore((s) => s.updateCard)
  const expenses = useExpenseStore((s) => s.expenses)
  const filters = useExpenseStore((s) => s.filters)

  const [editingId, setEditingId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [showAdd, setShowAdd] = useState(false)
  const [newName, setNewName] = useState('')
  const [newColor, setNewColor] = useState(PALETTE[0])
  const [alsoCreateCard, setAlsoCreateCard] = useState(true)
  const [linkingBankId, setLinkingBankId] = useState<string | null>(null)

  const summaries = useMemo(
    () => getBankSummary(banks, expenses, filters.month || 'all'),
    [banks, expenses, filters.month]
  )

  const realBanks = useMemo(() => summaries.filter((s) => s.bank.id !== 'no-bank'), [summaries])
  const noBank = useMemo(() => summaries.find((s) => s.bank.id === 'no-bank'), [summaries])

  // Total gasto no período por cartão (respeita filtro de mês ativo)
  const cardSpentById = useMemo(() => {
    const isAllMonths = !filters.month || filters.month === 'all'
    const map = new Map<string, number>()
    for (const e of expenses) {
      if (e.type === 'income' || e.cardId === 'cash') continue
      if (!isAllMonths && !e.date.startsWith(filters.month)) continue
      map.set(e.cardId, (map.get(e.cardId) ?? 0) + e.amount)
    }
    return map
  }, [expenses, filters.month])

  const totalReceived = useMemo(() => realBanks.reduce((s, b) => s + b.total, 0), [realBanks])
  const totalDebits = useMemo(() => realBanks.reduce((s, b) => s + b.debits, 0), [realBanks])
  const totalBalance = useMemo(() => realBanks.reduce((s, b) => s + b.balance, 0), [realBanks])
  const totalLinkedInvoice = useMemo(() => {
    let sum = 0
    for (const c of cards) {
      if (resolveCardBankId(c, banks)) {
        sum += cardSpentById.get(c.id) ?? 0
      }
    }
    return sum
  }, [banks, cards, cardSpentById])

  const unlinkedCards = useMemo(
    () => cards.filter((c) => c.id !== 'cash' && !resolveCardBankId(c, banks)),
    [cards, banks]
  )

  useEffect(() => {
    if (!showAdd) {
      setNewColor(PALETTE[0])
      setAlsoCreateCard(true)
    }
  }, [showAdd])

  function startEdit(id: string, name: string) {
    setEditingId(id)
    setEditName(name)
  }

  function saveEdit() {
    if (editingId && editName.trim()) updateBank(editingId, { name: editName.trim() })
    setEditingId(null)
    setEditName('')
  }

  function handleAdd() {
    const clean = newName.trim()
    if (!clean) return
    const created = addBank({ name: clean, color: newColor })
    if (alsoCreateCard) {
      addCard({ name: clean, color: newColor, bankId: created.id })
    }
    setNewName('')
    setShowAdd(false)
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-text-primary">Bancos & Contas</h2>
          <p className="text-sm text-text-secondary mt-0.5">
            Entradas, movimentações diretas e cartões de crédito integrados por instituição.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {onManage && (
            <button
              type="button"
              onClick={onManage}
              className="rounded-xl border border-border bg-surface px-3.5 py-2 text-xs font-semibold text-text-secondary transition-colors hover:border-accent/40 hover:text-accent"
            >
              Gerenciar bancos
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-3.5 py-2 text-xs font-semibold text-white shadow-sm shadow-accent/20 hover:bg-accent-hover transition-colors"
          >
            <Plus size={14} strokeWidth={2.5} />
            Novo banco
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      {banks.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="card px-5 py-4">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-text-tertiary">Saldo em contas</p>
              <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${totalBalance >= 0 ? 'bg-success/10 text-success' : 'bg-danger/10 text-danger'}`}>
                <Wallet size={14} />
              </span>
            </div>
            <p className={`mt-1.5 text-2xl font-bold tabular-nums tracking-tight ${totalBalance >= 0 ? 'text-text-primary' : 'text-danger'}`}>
              {formatBRL(totalBalance)}
            </p>
            <p className="mt-1 text-[11px] text-text-tertiary tabular-nums">
              {banks.length} {banks.length === 1 ? 'conta cadastrada' : 'contas cadastradas'}
            </p>
          </div>

          <div className="card px-5 py-4">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-text-tertiary">Fluxo direto</p>
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600">
                <TrendingUp size={14} />
              </span>
            </div>
            <p className="mt-1.5 text-2xl font-bold text-text-primary tabular-nums tracking-tight">
              {formatBRL(totalReceived)}
            </p>
            <p className="mt-1 text-[11px] text-text-tertiary tabular-nums">
              Saídas Pix/débito: <span className="font-medium text-text-secondary">{formatBRL(totalDebits)}</span>
            </p>
          </div>

          <div className="card px-5 py-4">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-text-tertiary">Cartões integrados</p>
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent/10 text-accent">
                <CreditCard size={14} />
              </span>
            </div>
            <p className="mt-1.5 text-2xl font-bold text-text-primary tabular-nums tracking-tight">
              {formatBRL(totalLinkedInvoice)}
            </p>
            <p className="mt-1 text-[11px] text-text-tertiary tabular-nums">
              Líquido após faturas:{' '}
              <span className={`font-semibold ${totalBalance - totalLinkedInvoice >= 0 ? 'text-success' : 'text-danger'}`}>
                {formatBRL(totalBalance - totalLinkedInvoice)}
              </span>
            </p>
          </div>
        </div>
      )}

      {/* Formulário inline rápido para criar banco (+ cartão opcional) */}
      {showAdd && (
        <div className="card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-text-primary">Cadastrar nova conta bancária</h3>
            <span className="text-[11px] text-text-tertiary">Ex.: C6 Bank, Nubank, Itaú</span>
          </div>

          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Nome do banco ou conta"
            className="w-full px-3.5 py-2.5 rounded-xl bg-surface-muted border border-border text-sm text-text-primary placeholder-text-tertiary outline-none focus:border-accent transition-colors"
            autoFocus
            onKeyDown={(e) => e.key === 'Enter' && handleAdd()}
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs text-text-tertiary font-medium">Cor:</span>
              <div className="flex flex-wrap gap-1.5">
                {PALETTE.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setNewColor(c)}
                    aria-label={`Cor ${c}`}
                    aria-pressed={newColor === c}
                    className={`w-5 h-5 rounded-full border-2 transition-transform ${
                      newColor === c ? 'border-text-primary scale-125' : 'border-transparent hover:scale-110'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>

            <label className="inline-flex items-center gap-2 cursor-pointer select-none rounded-xl border border-border bg-surface-muted/70 px-3 py-1.5 text-xs text-text-primary hover:border-accent/40 transition-colors">
              <input
                type="checkbox"
                checked={alsoCreateCard}
                onChange={(e) => setAlsoCreateCard(e.target.checked)}
                className="accent-accent rounded"
              />
              <CreditCard size={13} className="text-accent" />
              <span>Criar também cartão de crédito integrado</span>
            </label>
          </div>

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={handleAdd}
              className="flex-1 text-xs font-semibold bg-accent text-white rounded-xl py-2.5 hover:bg-accent-hover transition-colors"
            >
              {alsoCreateCard ? 'Salvar banco e cartão' : 'Salvar banco'}
            </button>
            <button
              type="button"
              onClick={() => { setShowAdd(false); setNewName('') }}
              className="text-xs text-text-secondary px-4 py-2.5 rounded-xl border border-border hover:bg-surface-hover transition-colors"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {/* Estado vazio ou Grid de Bancos */}
      {banks.length === 0 ? (
        <div className="card px-6 py-16 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-surface-muted text-text-tertiary">
            <Landmark size={26} strokeWidth={1.6} />
          </div>
          <p className="text-base font-semibold text-text-primary">Nenhum banco cadastrado</p>
          <p className="mt-1 text-xs text-text-tertiary max-w-sm mx-auto">
            Cadastre seus bancos (como C6 Bank, Nubank ou Itaú) e vincule seus cartões para ver o saldo líquido real de cada instituição.
          </p>
          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-accent px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-accent-hover transition-colors"
          >
            <Plus size={14} /> Cadastrar primeiro banco
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {realBanks.map((item) => {
            const { bank } = item
            const pct = item.percentage
            const isEditing = editingId === bank.id
            const linkedCards = getCardsForBank(bank, cards, banks)
            const linkedInvoice = linkedCards.reduce((sum, c) => sum + (cardSpentById.get(c.id) ?? 0), 0)
            const netAfterCard = item.balance - linkedInvoice

            return (
              <article
                key={bank.id}
                className="card overflow-hidden flex flex-col justify-between transition-all hover:border-border-strong hover:shadow-md"
              >
                {/* Barra superior na cor do banco */}
                <div className="h-1.5 w-full" style={{ backgroundColor: bank.color }} />

                <div className="p-5 space-y-4">
                  {/* Header do Card */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {linkedCards.length > 0 ? (
                        <div className="w-16 shrink-0" aria-hidden="true">
                          <CardArt card={linkedCards[0]} variant="mini" />
                        </div>
                      ) : (
                        <div
                          className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 shadow-xs"
                          style={{
                            backgroundColor: `${bank.color}1a`,
                            color: bank.color,
                            boxShadow: `inset 0 0 0 1px ${bank.color}33`,
                          }}
                          aria-hidden="true"
                        >
                          <Landmark size={19} strokeWidth={2} />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-base font-semibold text-text-primary truncate">{bank.name}</h3>
                          {linkedCards.length > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-accent/10 px-2 py-0.5 text-[10px] font-semibold text-accent">
                              <Link2 size={10} /> Conta + Cartão
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-text-tertiary mt-0.5 tabular-nums">
                          {item.transactions} entrada{item.transactions === 1 ? '' : 's'}
                          {pct > 0 ? ` · ${pct.toFixed(0)}% das receitas` : ''}
                        </p>
                      </div>
                    </div>

                    {!isEditing && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEdit(bank.id, bank.name)}
                          className="w-8 h-8 flex items-center justify-center rounded-xl text-text-tertiary hover:text-accent hover:bg-accent/10 transition-colors"
                          aria-label={`Editar ${bank.name}`}
                          title="Editar banco"
                        >
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7" />
                            <path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z" />
                          </svg>
                        </button>
                        <button
                          type="button"
                          onClick={() => removeBank(bank.id)}
                          className="w-8 h-8 flex items-center justify-center rounded-xl text-text-tertiary hover:text-danger hover:bg-danger/10 transition-colors"
                          aria-label={`Remover ${bank.name}`}
                          title="Remover banco"
                        >
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <polyline points="3 6 5 6 21 6" />
                            <path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6" />
                            <path d="M10 11v6M14 11v6" />
                          </svg>
                        </button>
                      </div>
                    )}
                  </div>

                  {isEditing ? (
                    <div className="space-y-2.5 rounded-xl bg-surface-muted p-3 border border-border">
                      <input
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="w-full bg-surface px-3 py-1.5 rounded-lg border border-border text-sm text-text-primary outline-none focus:border-accent"
                        autoFocus
                        onKeyDown={(e) => { if (e.key === 'Enter') saveEdit() }}
                      />
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[11px] text-text-tertiary mr-1">Cor:</span>
                        {PALETTE.map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => updateBank(bank.id, { color: c })}
                            aria-label={`Cor ${c}`}
                            aria-pressed={bank.color === c}
                            className={`w-4 h-4 rounded-full border transition-transform ${
                              bank.color === c ? 'border-text-primary scale-125' : 'border-transparent'
                            }`}
                            style={{ backgroundColor: c }}
                          />
                        ))}
                      </div>
                      <div className="flex gap-2">
                        <button type="button" onClick={saveEdit} className="text-xs font-semibold bg-accent text-white rounded-lg px-3 py-1">
                          Salvar
                        </button>
                        <button type="button" onClick={() => setEditingId(null)} className="text-xs text-text-secondary px-2 py-1">
                          Cancelar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      {/* Saldo + Entradas / Saídas diretas */}
                      <div className="flex flex-wrap items-end justify-between gap-4 pt-1">
                        <div>
                          <span className="text-[11px] font-medium uppercase tracking-wider text-text-tertiary block">
                            Saldo em conta
                          </span>
                          <span className={`text-2xl font-bold tabular-nums tracking-tight ${item.balance < 0 ? 'text-danger' : 'text-text-primary'}`}>
                            {formatBRL(item.balance)}
                          </span>
                        </div>

                        <div className="flex items-center gap-4 text-right">
                          <div>
                            <span className="inline-flex items-center gap-1 text-[10px] text-text-tertiary">
                              <TrendingUp size={10} className="text-success" /> Entradas
                            </span>
                            <p className="text-xs font-semibold text-success tabular-nums">{formatBRL(item.total)}</p>
                          </div>
                          <div>
                            <span className="inline-flex items-center gap-1 text-[10px] text-text-tertiary">
                              <TrendingDown size={10} className="text-danger" /> Pix / Débito
                            </span>
                            <p className="text-xs font-semibold text-text-secondary tabular-nums">{formatBRL(item.debits)}</p>
                          </div>
                        </div>
                      </div>

                      {/* Barra de participação */}
                      <div className="h-1.5 bg-surface-muted rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{ width: `${Math.min(100, pct).toFixed(0)}%`, backgroundColor: bank.color }}
                        />
                      </div>

                      {/* Integração com Cartão(ões) de Crédito */}
                      {linkedCards.length > 0 ? (
                        <div className="rounded-xl border border-border/80 bg-surface-muted/60 p-3 space-y-2.5">
                          {linkedCards.map((card) => {
                            const spent = cardSpentById.get(card.id) ?? 0
                            return (
                              <div key={card.id} className="flex items-center justify-between gap-3">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div className="w-14 shrink-0">
                                    <CardArt card={card} variant="mini" />
                                  </div>
                                  <div className="min-w-0">
                                    <p className="text-xs font-semibold text-text-primary truncate">{card.name}</p>
                                    <p className="text-[11px] text-text-tertiary tabular-nums">
                                      Fatura: <strong className="text-text-primary">{formatBRL(spent)}</strong>
                                      {card.dueDay ? ` · Vence dia ${card.dueDay}` : ''}
                                    </p>
                                  </div>
                                </div>

                                <div className="flex items-center gap-1 shrink-0">
                                  {onOpenCard && (
                                    <button
                                      type="button"
                                      onClick={() => onOpenCard(card.id)}
                                      className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-[11px] font-semibold text-text-primary hover:border-accent/40 hover:text-accent transition-colors"
                                    >
                                      Abrir <ArrowUpRight size={12} />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => updateCard(card.id, { bankId: 'none' })}
                                    title="Desvincular cartão desta conta"
                                    className="rounded-lg px-2 py-1.5 text-[11px] text-text-tertiary hover:text-danger hover:bg-danger/10 transition-colors"
                                  >
                                    Desvincular
                                  </button>
                                </div>
                              </div>
                            )
                          })}

                          <div className="flex items-center justify-between border-t border-border/60 pt-2 text-[11px]">
                            <span className="text-text-tertiary">Saldo livre após pagar fatura(s):</span>
                            <span className={`font-semibold tabular-nums ${netAfterCard >= 0 ? 'text-success' : 'text-danger'}`}>
                              {formatBRL(netAfterCard)}
                            </span>
                          </div>
                        </div>
                      ) : (
                        <div className="rounded-xl border border-dashed border-border px-3 py-2.5">
                          {linkingBankId === bank.id ? (
                            <div className="flex flex-wrap items-center gap-2">
                              {unlinkedCards.length > 0 && (
                                <select
                                  defaultValue=""
                                  onChange={(e) => {
                                    if (!e.target.value) return
                                    updateCard(e.target.value, { bankId: bank.id })
                                    setLinkingBankId(null)
                                  }}
                                  aria-label={`Escolher cartão existente para vincular a ${bank.name}`}
                                  className="flex-1 min-w-[150px] rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs text-text-primary"
                                >
                                  <option value="">Selecionar cartão existente...</option>
                                  {unlinkedCards.map((c) => (
                                    <option key={c.id} value={c.id}>{c.name}</option>
                                  ))}
                                </select>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  addCard({ name: bank.name, color: bank.color, bankId: bank.id })
                                  setLinkingBankId(null)
                                }}
                                className="rounded-lg bg-accent px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-accent-hover transition-colors"
                              >
                                + Criar cartão {bank.name}
                              </button>
                              <button
                                type="button"
                                onClick={() => setLinkingBankId(null)}
                                className="rounded-lg px-2 py-1.5 text-[11px] text-text-tertiary hover:text-text-primary"
                              >
                                Cancelar
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setLinkingBankId(bank.id)}
                              className="flex w-full items-center justify-between text-xs text-text-secondary hover:text-accent transition-colors"
                            >
                              <span className="inline-flex items-center gap-1.5">
                                <CreditCard size={13} className="text-text-tertiary" />
                                Integrar cartão de crédito desta conta
                              </span>
                              <span className="text-[11px] font-semibold text-accent">+ Vincular</span>
                            </button>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      )}

      {/* Bloco separado: movimentações sem banco cadastrado */}
      {noBank && (
        <div className="card p-4 flex flex-wrap items-center justify-between gap-3 bg-surface/80">
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-surface-muted text-text-tertiary shrink-0">
              <Wallet size={18} />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-text-primary">
                Movimentações sem conta vinculada <span className="font-normal text-text-tertiary">(Dinheiro / PIX)</span>
              </p>
              <p className="text-xs text-text-tertiary tabular-nums">
                Entradas: {formatBRL(noBank.total)} · Saídas: {formatBRL(noBank.debits)}
              </p>
            </div>
          </div>
          <span className={`text-lg font-bold tabular-nums ${noBank.balance < 0 ? 'text-danger' : 'text-text-secondary'}`}>
            {formatBRL(noBank.balance)}
          </span>
        </div>
      )}
    </div>
  )
}
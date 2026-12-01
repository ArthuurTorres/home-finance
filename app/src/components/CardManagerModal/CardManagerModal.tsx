import { useState, useEffect, useRef } from 'react'
import { CreditCard, Plus, Pencil, Trash2 } from 'lucide-react'
import { useExpenseStore } from '../../store/useExpenseStore'
import { ManagerShell } from '../ManagerShell/ManagerShell'
import { DeleteWithRedirectModal } from '../DeleteWithRedirectModal/DeleteWithRedirectModal'
import { CardArt } from '../CardArt/CardArt'
import { formatBRL, parseBRL, resolveCardBankId, type CreditCardDef } from '../../utils/finance'

interface CardManagerModalProps {
  isOpen: boolean
  onClose: () => void
  initialEditCard?: CreditCardDef | null
}

type Mode = 'list' | 'add' | 'edit'

const CARD_COLORS = [
  '#18181b', '#6366f1', '#8b5cf6', '#ec4899', '#f43f5e', '#f97316',
  '#eab308', '#22c55e', '#14b8a6', '#0ea5e9',
]

export function CardManagerModal({ isOpen, onClose, initialEditCard }: CardManagerModalProps) {
  const cards = useExpenseStore((s) => s.cards)
  const banks = useExpenseStore((s) => s.banks)
  const addCard = useExpenseStore((s) => s.addCard)
  const updateCard = useExpenseStore((s) => s.updateCard)
  const removeCard = useExpenseStore((s) => s.removeCard)
  const addBank = useExpenseStore((s) => s.addBank)
  const expenses = useExpenseStore((s) => s.expenses)

  const [mode, setMode] = useState<Mode>('list')
  const [editingCard, setEditingCard] = useState<CreditCardDef | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<CreditCardDef | null>(null)

  const [name, setName] = useState('')
  const [color, setColor] = useState(CARD_COLORS[0])
  const [limitText, setLimitText] = useState('')
  const [closingDay, setClosingDay] = useState('')
  const [dueDay, setDueDay] = useState('')
  const [selectedBankId, setSelectedBankId] = useState<string>('')
  const nameRef = useRef<HTMLInputElement>(null)

  const resetForm = () => {
    setName('')
    setColor(CARD_COLORS[0])
    setLimitText('')
    setClosingDay('')
    setDueDay('')
    setSelectedBankId('')
  }

  useEffect(() => {
    if (!isOpen) return
    if (initialEditCard) {
      setEditingCard(initialEditCard)
      setName(initialEditCard.name)
      setColor(initialEditCard.color)
      setLimitText(initialEditCard.limitCents ? formatBRL(initialEditCard.limitCents).replace(/[^\d,]/g, '') : '')
      setClosingDay(initialEditCard.closingDay ? String(initialEditCard.closingDay) : '')
      setDueDay(initialEditCard.dueDay ? String(initialEditCard.dueDay) : '')
      setSelectedBankId(resolveCardBankId(initialEditCard, banks) ?? '')
      setMode('edit')
      return
    }
    setMode('list')
    setEditingCard(null)
    resetForm()
  }, [isOpen, initialEditCard, banks])

  useEffect(() => {
    if (mode === 'add' || mode === 'edit') {
      setTimeout(() => nameRef.current?.focus(), 50)
    }
  }, [mode])

  const parseDay = (raw: string): number | undefined => {
    const n = parseInt(raw, 10)
    return n >= 1 && n <= 28 ? n : undefined
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return

    let resolvedBankId = selectedBankId || 'none'
    if (selectedBankId === '__create__') {
      const createdBank = addBank({ name: trimmed, color })
      resolvedBankId = createdBank.id
    }

    const parsedLimit = limitText.trim() ? parseBRL(limitText.replace(/\./g, '')) : 0
    const cardPayload = {
      name: trimmed,
      color,
      limitCents: parsedLimit > 0 ? parsedLimit : undefined,
      closingDay: parseDay(closingDay),
      dueDay: parseDay(dueDay),
      bankId: resolvedBankId,
    }

    if (mode === 'add') {
      addCard(cardPayload)
    } else if (editingCard) {
      updateCard(editingCard.id, cardPayload)
    }
    setMode('list')
    setEditingCard(null)
    resetForm()
  }

  const startEdit = (card: CreditCardDef) => {
    setEditingCard(card)
    setName(card.name)
    setColor(card.color)
    setLimitText(card.limitCents ? formatBRL(card.limitCents).replace(/[^\d,]/g, '') : '')
    setClosingDay(card.closingDay ? String(card.closingDay) : '')
    setDueDay(card.dueDay ? String(card.dueDay) : '')
    setSelectedBankId(resolveCardBankId(card, banks) ?? '')
    setMode('edit')
  }

  const confirmDelete = (redirectToId?: string) => {
    if (!deleteTarget) return
    removeCard(deleteTarget.id, redirectToId)
    setDeleteTarget(null)
  }

  const getExpenseCount = (cardId: string) =>
    expenses.filter((e) => e.cardId === cardId).length

  const linkedCount = deleteTarget ? getExpenseCount(deleteTarget.id) : 0

  if (mode === 'add' || mode === 'edit') {
    return (
      <ManagerShell
        isOpen={isOpen}
        onClose={onClose}
        title={mode === 'add' ? 'Novo cartão' : 'Editar cartão'}
        subtitle="Cartão de crédito usado nas despesas"
        accent={color}
        icon={<CreditCard size={20} />}
      >
        <form onSubmit={handleSubmit} className="space-y-5 md:grid md:grid-cols-[1fr_auto] md:gap-6 md:space-y-0">
          {/* Coluna esquerda: formulário */}
          <div className="space-y-5">
          <div>
            <label
              htmlFor="card-name"
              className="block text-xs font-medium text-text-secondary mb-1.5 uppercase tracking-wider"
            >
              Nome
            </label>
            <input
              ref={nameRef}
              id="card-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Nubank, Itaú..."
              className="w-full px-4 py-2.5 rounded-xl bg-surface-muted border border-border text-text-primary text-sm focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent transition-all placeholder:text-text-tertiary"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-text-secondary mb-2 uppercase tracking-wider">
              Cor
            </label>
            <div className="flex flex-wrap gap-2">
              {CARD_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  aria-pressed={color === c}
                  className={`h-8 rounded-full px-3 inline-flex items-center gap-2 border-2 transition-all duration-200 ${
                    color === c
                      ? 'border-text-primary scale-105 shadow-sm'
                      : 'border-transparent opacity-60 hover:opacity-100 hover:scale-105'
                  }`}
                  style={{ backgroundColor: `${c}22` }}
                  aria-label={`Selecionar cor ${c}`}
                >
                  <span
                    className="w-4 h-4 rounded-full shrink-0"
                    style={{ backgroundColor: c }}
                    aria-hidden="true"
                  />
                  {color === c && (
                    <svg className="w-3 h-3" style={{ color: c }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3} aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  )}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label
                htmlFor="card-limit"
                className="block text-[11px] font-medium text-text-secondary mb-1 uppercase tracking-wider"
              >
                Limite (R$)
              </label>
              <input
                id="card-limit"
                type="text"
                inputMode="decimal"
                value={limitText}
                onChange={(e) => setLimitText(e.target.value)}
                placeholder="5.000,00"
                className="w-full px-3 py-2 rounded-xl bg-surface-muted border border-border text-text-primary text-xs focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
              />
            </div>
            <div>
              <label
                htmlFor="card-closing"
                className="block text-[11px] font-medium text-text-secondary mb-1 uppercase tracking-wider"
              >
                Fecha dia
              </label>
              <input
                id="card-closing"
                type="number"
                min={1}
                max={28}
                value={closingDay}
                onChange={(e) => setClosingDay(e.target.value)}
                placeholder="Ex: 5"
                className="w-full px-3 py-2 rounded-xl bg-surface-muted border border-border text-text-primary text-xs focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
              />
            </div>
            <div>
              <label
                htmlFor="card-due"
                className="block text-[11px] font-medium text-text-secondary mb-1 uppercase tracking-wider"
              >
                Vence dia
              </label>
              <input
                id="card-due"
                type="number"
                min={1}
                max={28}
                value={dueDay}
                onChange={(e) => setDueDay(e.target.value)}
                placeholder="Ex: 12"
                className="w-full px-3 py-2 rounded-xl bg-surface-muted border border-border text-text-primary text-xs focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="card-bank-link"
              className="block text-xs font-medium text-text-secondary mb-1.5 uppercase tracking-wider"
            >
              Conta bancária vinculada (opcional)
            </label>
            <select
              id="card-bank-link"
              value={selectedBankId}
              onChange={(e) => setSelectedBankId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-surface-muted border border-border text-text-primary text-xs focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
            >
              <option value="">Sem conta vinculada (cartão independente)</option>
              <option value="__create__">+ Criar também conta bancária com o mesmo nome/cor</option>
              {banks.map((b) => (
                <option key={b.id} value={b.id}>
                  Conta: {b.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex gap-3 pt-1">
            <button
              type="button"
              onClick={() => setMode('list')}
              className="flex-1 py-2.5 px-4 rounded-xl border border-border text-text-secondary hover:bg-surface-muted transition-all text-sm font-medium"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="flex-1 py-2.5 px-4 rounded-xl bg-accent text-white font-semibold hover:bg-accent-hover active:scale-[0.98] transition-all shadow-lg shadow-accent/25 text-sm"
            >
              {mode === 'add' ? 'Criar cartão' : 'Salvar'}
            </button>
          </div>
          </div>

          {/* Coluna direita: preview ao vivo com a arte real do cartão (clicável para ver o verso) */}
          <div className="flex flex-col items-center md:w-60 md:pt-2">
            <div className="w-56">
              <CardArt
                flippable
                card={{
                  id: editingCard?.id ?? 'preview',
                  name: name.trim() || 'Nome do Cartão',
                  color,
                  limitCents: Math.round((parseFloat(limitText.replace(/\./g, '').replace(',', '.')) || 0) * 100) || undefined,
                  closingDay: Number(closingDay) || undefined,
                  dueDay: Number(dueDay) || undefined,
                }}
              />
            </div>
            <p className="mt-3 text-center text-xs text-text-tertiary">
              Pré-visualização — clique no cartão para girar e conferir o verso
            </p>
          </div>
        </form>
      </ManagerShell>
    )
  }

  return (
    <>
      <ManagerShell
        isOpen={isOpen}
        onClose={onClose}
        title="Gerenciar cartões"
        subtitle={`${cards.length} ${cards.length === 1 ? 'cartão cadastrado' : 'cartões cadastrados'}`}
        accent="#6366f1"
        icon={<CreditCard size={20} />}
        footer={
          <button
            onClick={() => setMode('add')}
            className="w-full py-2.5 px-4 rounded-xl bg-accent text-white font-semibold hover:bg-accent-hover active:scale-[0.98] transition-all shadow-lg shadow-accent/25 text-sm flex items-center justify-center gap-2"
          >
            <Plus size={16} />
            Adicionar cartão
          </button>
        }
      >
        {cards.length === 0 ? (
          <div className="py-12 text-center">
            <div className="w-16 h-16 rounded-2xl bg-surface-muted mx-auto mb-3 flex items-center justify-center">
              <CreditCard size={28} className="text-text-tertiary" />
            </div>
            <p className="text-sm text-text-secondary font-medium">Nenhum cartão cadastrado</p>
            <p className="text-xs text-text-tertiary mt-1">Adicione seu primeiro cartão abaixo</p>
          </div>
        ) : (
          <div className="space-y-2">
            {cards.map((card) => {
              const count = getExpenseCount(card.id)
              return (
                <div
                  key={card.id}
                  className="group flex items-center gap-3.5 p-3 rounded-xl border border-border hover:bg-surface-muted transition-all duration-200"
                >
                  <div className="w-16 shrink-0" aria-hidden="true">
                    <CardArt card={card} variant="mini" />
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold text-text-primary truncate">{card.name}</p>
                      {(() => {
                        const resolvedId = resolveCardBankId(card, banks)
                        const linkedBank = resolvedId ? banks.find((b) => b.id === resolvedId) : undefined
                        if (!linkedBank) return null
                        return (
                          <span className="inline-flex items-center gap-1 rounded-full bg-surface-muted border border-border px-2 py-0.5 text-[10px] font-medium text-text-secondary shrink-0">
                            <span
                              className="w-1.5 h-1.5 rounded-full"
                              style={{ backgroundColor: linkedBank.color }}
                            />
                            {linkedBank.name}
                          </span>
                        )
                      })()}
                    </div>
                    <p className="text-xs text-text-tertiary tabular-nums">
                      {count} {count === 1 ? 'lançamento' : 'lançamentos'}
                      {card.limitCents ? ` · Limite ${formatBRL(card.limitCents)}` : ''}
                      {card.dueDay ? ` · Vence dia ${card.dueDay}` : ''}
                    </p>
                  </div>

                  <div className="flex gap-0.5 opacity-75 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-200">
                    <button
                      onClick={() => startEdit(card)}
                      className="p-2 rounded-lg text-text-tertiary hover:text-accent hover:bg-accent/10 transition-all"
                      aria-label={`Editar ${card.name}`}
                      title="Editar"
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      onClick={() => setDeleteTarget(card)}
                      className="p-2 rounded-lg text-text-tertiary hover:text-red-500 hover:bg-red-500/10 transition-all"
                      aria-label={`Excluir ${card.name}`}
                      title="Excluir"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </ManagerShell>

      <DeleteWithRedirectModal
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        subject={`o cartão "${deleteTarget?.name ?? ''}"`}
        linkedLabel="lançamentos"
        linkedCount={linkedCount}
        targetLabel="cartão de destino"
        options={cards
          .filter((c) => c.id !== deleteTarget?.id)
          .map((c) => ({ id: c.id, name: c.name, color: c.color }))}
      />
    </>
  )
}
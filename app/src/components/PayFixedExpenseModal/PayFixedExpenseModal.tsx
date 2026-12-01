import { useEffect, useState } from 'react'
import { UserCheck, X } from 'lucide-react'
import { useExpenseStore } from '../../store/useExpenseStore'
import { useOptionalAuth } from '../../contexts/AuthContext'
import { formatBRL, type CardId, type Expense, type Member, type MemberAvatar } from '../../utils/finance'
import { AvatarIcon } from '../AvatarIcon/AvatarIcon'
import { CreditCard } from '../CreditCard/CreditCard'

interface PayFixedExpenseModalProps {
  expense: Expense | null
  onClose: () => void
  onConfirm: (data: { cardId: CardId; bankId?: string; memberId?: string }) => void
}

function renderMemberAvatar(avatar: MemberAvatar | null | undefined, name: string) {
  if (avatar) {
    return <AvatarIcon type={avatar} className="w-4 h-4 text-white" />
  }
  const parts = name.trim().split(/\s+/)
  const initials = parts.length >= 2 ? (parts[0][0] + parts[1][0]).toUpperCase() : name.slice(0, 2).toUpperCase()
  return <span className="text-white font-bold text-xs">{initials}</span>
}

/**
 * Modal de pagamento de despesa fixa: coleta quem pagou (no espaço Casa) e
 * a forma de pagamento (Dinheiro/PIX + conta ou Cartão de Crédito) somente ao pagar.
 */
export function PayFixedExpenseModal({
  expense,
  onClose,
  onConfirm,
}: PayFixedExpenseModalProps) {
  const banks = useExpenseStore((s) => s.banks)
  const cards = useExpenseStore((s) => s.cards)
  const members = useExpenseStore((s) => s.members)
  const activeMemberId = useExpenseStore((s) => s.activeMemberId)
  const activeScope = useExpenseStore((s) => s.activeScope)
  const auth = useOptionalAuth()
  const authUser = auth?.user

  const personalMember =
    members.find((m) => m.id === activeMemberId) ??
    members.find((m) => authUser?.id && (m.userId === authUser.id || m.id === authUser.id)) ??
    members[0]
  const personalResponsibleId = personalMember?.id ?? authUser?.id ?? undefined
  const personalDisplayName =
    personalMember?.name ??
    (authUser?.user_metadata?.display_name as string | undefined)?.trim() ??
    authUser?.email?.split('@')[0] ??
    'Você'

  const isPersonal = Boolean(expense && (expense.scope === 'personal' || activeScope === 'personal'))

  const [selectedCardId, setSelectedCardId] = useState<CardId>('cash')
  const [selectedBankId, setSelectedBankId] = useState<string>('')
  const [selectedMemberId, setSelectedMemberId] = useState<string | undefined>(undefined)

  useEffect(() => {
    if (!expense) return
    setSelectedCardId(expense.cardId || 'cash')
    setSelectedBankId(expense.bankId ?? (banks.length === 1 ? banks[0].id : ''))
    setSelectedMemberId(
      isPersonal ? personalResponsibleId : (expense.memberId ?? activeMemberId ?? undefined)
    )
  }, [expense, banks, isPersonal, personalResponsibleId, activeMemberId])

  useEffect(() => {
    if (!expense) return
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [expense, onClose])

  if (!expense) return null

  const needsBank = selectedCardId === 'cash' && banks.length > 0
  const canConfirm = !needsBank || selectedBankId.length > 0

  function handleConfirm() {
    if (!canConfirm) return
    onConfirm({
      cardId: selectedCardId,
      bankId: selectedCardId === 'cash' ? (selectedBankId || undefined) : undefined,
      memberId: isPersonal ? personalResponsibleId : selectedMemberId,
    })
    onClose()
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/45 backdrop-blur-sm animate-fade-in"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pay-fixed-title"
        className="relative w-full max-w-md card p-6 animate-scale-in max-h-[90vh] overflow-y-auto space-y-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-accent">
              Pagamento de despesa fixa
            </p>
            <h3 id="pay-fixed-title" className="text-lg font-bold text-text-primary mt-0.5">
              {expense.description}
            </h3>
            <p className="text-sm font-semibold text-text-secondary tabular-nums mt-0.5">
              {formatBRL(expense.amount)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-text-tertiary hover:bg-surface-hover transition-colors"
            aria-label="Fechar"
          >
            <X size={18} />
          </button>
        </div>

        {/* Quem pagou? */}
        {isPersonal ? (
          <div>
            <p className="text-xs font-medium text-text-secondary mb-1.5">Quem pagou?</p>
            <div className="inline-flex items-center gap-2 rounded-xl border border-accent/30 bg-accent/8 px-3 py-2">
              {personalMember ? (
                <div
                  className="w-6 h-6 rounded-full flex items-center justify-center shrink-0"
                  style={{ backgroundColor: personalMember.color }}
                >
                  {renderMemberAvatar(personalMember.avatar, personalMember.name)}
                </div>
              ) : (
                <UserCheck size={15} className="text-accent shrink-0" />
              )}
              <span className="text-xs font-semibold text-accent">{personalDisplayName}</span>
              <span className="text-[10px] text-text-tertiary">· automático no Pessoal</span>
            </div>
          </div>
        ) : members.length > 0 && (
          <div>
            <p className="text-xs font-medium text-text-secondary mb-1.5">Quem pagou?</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setSelectedMemberId(undefined)}
                className={`px-3 py-2 rounded-xl border text-xs font-semibold transition-all ${
                  !selectedMemberId
                    ? 'border-accent bg-accent/10 text-accent'
                    : 'border-border bg-surface text-text-tertiary hover:border-text-tertiary/30'
                }`}
              >
                Sem responsável
              </button>
              {members.map((member: Member) => (
                <button
                  key={member.id}
                  type="button"
                  onClick={() => setSelectedMemberId(member.id)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-xl border transition-all ${
                    selectedMemberId === member.id
                      ? 'border-accent bg-accent/10 shadow-sm'
                      : 'border-border bg-surface hover:border-text-tertiary/30'
                  }`}
                >
                  <div
                    className="w-6 h-6 rounded-full flex items-center justify-center shrink-0"
                    style={{ backgroundColor: member.color }}
                  >
                    {renderMemberAvatar(member.avatar, member.name)}
                  </div>
                  <span
                    className={`text-xs font-medium truncate max-w-[110px] ${
                      selectedMemberId === member.id ? 'text-accent' : 'text-text-secondary'
                    }`}
                  >
                    {member.name}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Forma de pagamento */}
        <div>
          <p className="text-xs font-medium text-text-secondary mb-1.5">Forma de pagamento</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSelectedCardId('cash' as CardId)}
              className={`w-[108px] aspect-[1.586] shrink-0 rounded-2xl border-2 flex flex-col items-center justify-center gap-1 transition-all ${
                selectedCardId === 'cash'
                  ? 'border-accent bg-accent/10 shadow-sm -translate-y-0.5'
                  : 'border-border bg-surface-muted hover:border-text-tertiary/30'
              }`}
              aria-label="Pagar com Dinheiro, PIX ou Débito"
              aria-pressed={selectedCardId === 'cash'}
            >
              <svg
                className={`w-5 h-5 ${selectedCardId === 'cash' ? 'text-accent' : 'text-text-tertiary'}`}
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z"
                />
              </svg>
              <span
                className={`text-[9px] font-bold uppercase tracking-tight leading-none ${
                  selectedCardId === 'cash' ? 'text-accent' : 'text-text-tertiary'
                }`}
              >
                Dinheiro/PIX
              </span>
            </button>

            {cards.map((card) => (
              <CreditCard
                key={card.id}
                id={card.id}
                name={card.name}
                color={card.color}
                isSelected={selectedCardId === card.id}
                onSelect={(id) => setSelectedCardId(id as CardId)}
              />
            ))}
          </div>
        </div>

        {/* Conta de saída (apenas quando Dinheiro/PIX/Débito) */}
        {selectedCardId === 'cash' && (
          <div>
            <p className="text-xs font-medium text-text-secondary mb-1.5">De qual conta saiu?</p>
            {banks.length === 0 ? (
              <p className="text-xs text-text-tertiary">
                Nenhum banco cadastrado — pagamento será registrado sem conta vinculada.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {banks.map((bank) => (
                  <button
                    key={bank.id}
                    type="button"
                    onClick={() => setSelectedBankId(bank.id)}
                    className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-medium transition-all ${
                      selectedBankId === bank.id
                        ? 'border-accent bg-accent/10 text-accent shadow-sm'
                        : 'border-border bg-surface text-text-secondary hover:border-text-tertiary/30'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: bank.color }}
                      aria-hidden="true"
                    />
                    <span className="truncate max-w-[140px]">{bank.name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="flex gap-2.5 pt-2 border-t border-border">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 px-4 rounded-xl border border-border text-text-secondary hover:bg-surface-hover transition-all text-sm font-medium"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={!canConfirm}
            onClick={handleConfirm}
            className="flex-1 py-2.5 px-4 rounded-xl bg-accent text-white hover:bg-accent/90 transition-all text-sm font-semibold disabled:opacity-40 disabled:cursor-not-allowed shadow-sm"
          >
            Confirmar pagamento
          </button>
        </div>
      </div>
    </div>
  )
}

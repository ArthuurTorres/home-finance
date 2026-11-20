import { useState, useEffect, useRef } from 'react'
import { useExpenseStore } from '../../store/useExpenseStore'
import { parseBRL, formatBRL, getInstallmentValue, ESSENTIALITY_OPTIONS, PRIVACY_OPTIONS } from '../../utils/finance'
import type { Category, CardId, TransactionType, Member, MemberAvatar, Essentiality, Scope } from '../../utils/finance'
import { CreditCard } from '../CreditCard/CreditCard'
import { AvatarIcon } from '../AvatarIcon/AvatarIcon'
import { getCategoryIcon } from '../../utils/categoryIcons'

interface FormState {
  description: string
  date: string
  amount: string
  dueDay: number
  installments: number
  category: Category
  cardId: CardId
  bankId: string
  isPaid: boolean
  isRecurring: boolean
  type: TransactionType
  memberId: string | undefined
  essentiality: Essentiality | null
  tags: string[]
  scope: Scope
}

const INITIAL_FORM: FormState = {
  description: '',
  date: new Date().toISOString().split('T')[0],
  amount: '',
  dueDay: 10,
  installments: 1,
  category: '' as Category,
  cardId: 'cash' as CardId,
  bankId: '',
  isPaid: false,
  isRecurring: false,
  type: 'expense',
  memberId: undefined,
  essentiality: null,
  tags: [],
  scope: 'house',
}

const INSTALLMENT_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]

interface TransactionFormProps {
  onSuccess?: () => void
}

export function TransactionForm({ onSuccess }: TransactionFormProps) {
  const addExpense = useExpenseStore((s) => s.addExpense)
  const updateExpense = useExpenseStore((s) => s.updateExpense)
  const editingId = useExpenseStore((s) => s.editingId)
  const setEditingId = useExpenseStore((s) => s.setEditingId)
  const expenses = useExpenseStore((s) => s.expenses)
  const filters = useExpenseStore((s) => s.filters)
  const categories = useExpenseStore((s) => s.categories)
  const categoryIcons = useExpenseStore((s) => s.categoryIcons)
  const cards = useExpenseStore((s) => s.cards)
  const banks = useExpenseStore((s) => s.banks)
  const members = useExpenseStore((s) => s.members)
  const activeScope = useExpenseStore((s) => s.activeScope)

  const getInitials = (name: string) => {
    const parts = name.trim().split(/\s+/)
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase()
    return name.slice(0, 2).toUpperCase()
  }

  const renderAvatarContent = (avatar: MemberAvatar | null | undefined, name: string) => {
    if (avatar) {
      return <AvatarIcon type={avatar} className="w-4 h-4 text-white" />
    }
    return <span className="text-white font-bold text-xs">{getInitials(name)}</span>
  }

  const [form, setForm] = useState<FormState>({ ...INITIAL_FORM, scope: activeScope })
  const [touched, setTouched] = useState({ description: false, amount: false, bank: false, category: false, date: false })
  const [saving, setSaving] = useState(false)
  const amountRef = useRef<HTMLInputElement>(null)

  /**
   * Passo 1 do fluxo: o que registrar?
   * 'variable' → despesa única | 'fixed' → despesa recorrente | 'income' → receita
   * null = tela de escolha. Editar uma transação pula direto pro form.
   */
  const [kind, setKind] = useState<'variable' | 'fixed' | 'income' | null>(
    editingId ? (expenses.find((e) => e.id === editingId)?.isRecurring ? 'fixed' : expenses.find((e) => e.id === editingId)?.type === 'income' ? 'income' : 'variable') : null
  )

  // Preenche formulário quando editingId muda na store
  useEffect(() => {
    if (editingId) {
      const expense = expenses.find((e) => e.id === editingId)
      if (expense) {
        setKind(
          expense.type === 'income' ? 'income' : expense.isRecurring ? 'fixed' : 'variable'
        )
        setForm({
          description: expense.description,
          date: expense.date,
          amount: formatBRL(expense.amount).replace(/[^\d,]/g, ''),
          dueDay: expense.dueDay,
          installments: expense.installments,
          category: expense.category,
          cardId: expense.cardId,
          bankId: expense.bankId ?? '',
          isPaid: expense.isPaid ?? false,
          isRecurring: expense.isRecurring ?? false,
          type: expense.type ?? 'expense',
          memberId: expense.memberId,
          essentiality: expense.essentiality ?? null,
          tags: expense.tags ?? [],
          scope: expense.scope ?? 'house',
        })
        amountRef.current?.focus()
      }
    } else {
      setForm((f) => ({
        ...INITIAL_FORM,
        scope: activeScope,
        category: categories[0] ?? '',
        cardId: (filters.cardId !== 'all' ? filters.cardId : f.cardId) || (cards[0]?.id ?? ''),
        bankId: '',
        isRecurring: false,
      }))
    }
  }, [editingId, expenses, filters.cardId, cards, banks])

  function handleAmountChange(e: React.ChangeEvent<HTMLInputElement>) {
    const raw = e.target.value
    if (!raw) {
      setForm({ ...form, amount: '' })
      return
    }
    // Normalização pt-BR: remove pontos de milhar e converte vírgula decimal para ponto
    // Ex: "1.000,50" → "1000.50"; "1000" → "1000"; "1,5" → "1.5"
    const cleaned = raw.replace(/[^\d.,]/g, '')
    const hasComma = cleaned.includes(',')
    const hasDot = cleaned.includes('.')
    let normalized: string
    if (hasComma && hasDot) {
      // Ambos presentes: assume que o último é o separador decimal
      const lastComma = cleaned.lastIndexOf(',')
      const lastDot = cleaned.lastIndexOf('.')
      if (lastComma > lastDot) {
        // Vírgula é decimal (padrão BR): "1.000,50"
        normalized = cleaned.replace(/\./g, '').replace(',', '.')
      } else {
        // Ponto é decimal (formato US): "1,000.50"
        normalized = cleaned.replace(/,/g, '')
      }
    } else if (hasComma) {
      // Apenas vírgula: sempre decimal em pt-BR
      normalized = cleaned.replace(',', '.')
    } else {
      // Apenas ponto ou só dígitos
      normalized = cleaned
    }
    if (!normalized || normalized === '.') {
      setForm({ ...form, amount: '' })
      return
    }
    const num = parseFloat(normalized)
    if (isNaN(num) || num < 0) return
    // Limite de R$ 9.999.999,99
    if (num > 9999999.99) return

    // Máscara BRL em tempo real: agrupa milhares com ponto, mantém os decimais
    // exatamente como digitados. Ex: "1500" → "1.500"; "1500,5" → "1.500,5"
    const [intPart, decPart] = normalized.split('.')
    const intFmt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
    setForm({ ...form, amount: decPart !== undefined ? `${intFmt},${decPart}` : intFmt })
  }
  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const amountCents = parseBRL(form.amount.replace(/\./g, ''))
    if (!form.description.trim() || amountCents <= 0) return
    if (bankNeeded && !form.bankId) return
    if (saving) return

    setSaving(true)

    // Receita não tem cartão: sempre Dinheiro/PIX/Débito.
    // Despesa: usa o selecionado, ou o filtro ativo, ou o primeiro cartão disponível.
    const resolvedCardId =
      form.type === 'income'
        ? ('cash' as CardId)
        : form.cardId || (filters.cardId !== 'all' ? filters.cardId : '') || (cards[0]?.id ?? 'cash')

    // Contas comuns entram quitadas; só as fixas ficam pendentes para pagamento manual.
    // Parceladas continuam pendentes: as parcelas futuras são dívida.
    const isPaid = form.isPaid || (!form.isRecurring && form.installments <= 1)

    const payload = {
      description: form.description.trim(),
      date: form.date,
      amount: amountCents,
      dueDay: form.dueDay,
      installments: form.installments,
      category: form.category,
      cardId: resolvedCardId,
      bankId: bankNeeded ? form.bankId : undefined,
      memberId: form.memberId || undefined,
      isPaid,
      isRecurring: form.isRecurring,
      paidInstallments: isPaid ? form.installments : 0,
      type: form.type,
      essentiality: form.type === 'income' ? null : form.essentiality,
      tags: form.tags,
      scope: form.scope,
    }

    if (editingId) {
      updateExpense(editingId, payload)
    } else {
      addExpense(payload)
    }

    setForm({
      ...INITIAL_FORM,
      scope: activeScope,
      cardId: (filters.cardId !== 'all' ? filters.cardId : form.cardId) || (cards[0]?.id ?? ''),
    })
    setTouched({ description: false, amount: false, bank: false, category: false, date: false })
    setKind(null) // volta ao passo de escolha para o próximo lançamento
    setSaving(false)
    onSuccess?.()
    if (!editingId) amountRef.current?.focus()
  }

  function cancelEdit() {
    setEditingId(null)
    setForm({
      ...INITIAL_FORM,
      scope: activeScope,
      cardId: (filters.cardId !== 'all' ? filters.cardId : form.cardId) || (cards[0]?.id ?? ''),
    })
    setTouched({ description: false, amount: false, bank: false, category: false, date: false })
    amountRef.current?.focus()
  }

  // Troca de tipo limpa os campos que não se aplicam ao novo tipo
  function changeType(next: TransactionType) {
    setForm((f) => ({
      ...f,
      type: next,
      installments: next === 'income' ? 1 : f.installments,
      isPaid: next === 'income' ? false : f.isPaid,
      isRecurring: false,
      cardId: next === 'income' ? ('cash' as CardId) : f.cardId,
      essentiality: null,
      scope: 'house',
    }))
  }

  /**
   * Escolha do passo 1. Aplica o tipo no form antes de mostrar os campos.
   * Fixa: entra já marcada, pagando por conta (nunca cartão).
   */
  function chooseKind(next: 'variable' | 'fixed' | 'income') {
    setKind(next)
    if (next === 'fixed') {
      setForm((f) => ({
        ...f,
        type: 'expense' as const,
        isRecurring: true,
        cardId: 'cash' as CardId,
        installments: 1,
      }))
    } else {
      changeType(next === 'income' ? 'income' : 'expense')
    }
  }

  const isIncome = form.type === 'income'
  const amountCents = parseBRL(form.amount.replace(/\./g, '').replace(',', '.'))
  const isFixedExpense = !isIncome && form.isRecurring
  const isCashPayment = form.cardId === 'cash'
  // Receita sempre pede a conta de entrada. Despesa só pede quando o pagamento sai da conta
  // (dinheiro/PIX) — no cartão o valor vai para a fatura. Despesa fixa escolhe a conta ao pagar.
  const bankNeeded = isIncome || (isCashPayment && !isFixedExpense)
  const canSubmit =
    form.description.trim().length > 0 && amountCents > 0 && (!bankNeeded || form.bankId.length > 0)
  const installmentValue = form.installments > 1 ? getInstallmentValue(amountCents, form.installments) : 0
  const isCreditCard = form.cardId !== 'cash'
  const showDueDay = !isIncome && (form.installments > 1 || form.isRecurring)

  // Validação visual em tempo real: só acusa depois do primeiro toque no campo
  const descriptionInvalid = touched.description && form.description.trim().length === 0
  const amountInvalid = touched.amount && amountCents <= 0
  const bankInvalid = touched.bank && bankNeeded && form.bankId.length === 0

  const inputClass = (invalid?: boolean) =>
    `w-full px-4 py-2.5 rounded-xl border bg-surface text-text-primary placeholder-text-tertiary focus:outline-none focus:ring-2 focus:border-accent transition-all text-sm ${
      invalid
        ? 'border-danger/60 focus:ring-danger/40 focus:border-danger'
        : 'border-border focus:ring-accent/60'
    }`
  const labelClass = 'block text-xs font-semibold text-text-secondary uppercase tracking-wider mb-1.5'
  const sectionHeaderClass = 'flex items-center gap-2.5 pt-2'
  const sectionTitleClass = 'text-[11px] font-bold uppercase tracking-[0.12em] text-text-tertiary'
  const SectionHeader = ({ title, step }: { title: string; step: number }) => (
    <div className={sectionHeaderClass}>
      <span
        className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold text-accent bg-accent/10 border border-accent/30"
        aria-hidden="true"
      >
        {step}
      </span>
      <span className={sectionTitleClass}>{title}</span>
      <span className="flex-1 h-px bg-border" aria-hidden="true" />
    </div>
  )
  const chipClass = (active: boolean) =>
    `px-3 py-1.5 rounded-lg border text-xs font-medium transition-all ${
      active
        ? 'border-accent bg-accent/10 text-accent shadow-sm'
        : 'border-border bg-surface text-text-secondary hover:border-text-tertiary/40'
    }`

  const bankField = (
    <div>
      <label className={labelClass}>
        {isIncome ? 'Onde o valor entrou?' : 'De qual conta saiu?'}
        <span className="ml-1.5 text-danger" aria-hidden="true">*</span>
        {bankInvalid && (
          <span className="ml-2 text-[10px] font-medium normal-case tracking-normal text-danger">
            escolha o banco
          </span>
        )}
      </label>
      {banks.length === 0 ? (
        <p className="text-xs text-text-tertiary">
          Nenhum banco cadastrado. Cadastre um em “Gerenciar Bancos” para lançar transações.
        </p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {banks.map((bank) => {
            const selected = form.bankId === bank.id
            const selectedClass = isIncome
              ? 'border-success bg-success/10 shadow-sm'
              : 'border-accent bg-accent/10 shadow-sm'
            const textClass = isIncome ? 'text-success' : 'text-accent'
            return (
              <button
                key={bank.id}
                type="button"
                onClick={() => setForm((f) => ({ ...f, bankId: bank.id }))}
                aria-pressed={selected}
                aria-label={`Selecionar banco ${bank.name}`}
                className={`px-3 h-14 rounded-xl border-2 flex items-center gap-2 transition-all duration-200 ${
                  selected ? selectedClass : 'border-border bg-surface-muted hover:border-text-tertiary/30'
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: bank.color }}
                  aria-hidden="true"
                />
                <span
                  className={`text-[10px] font-bold uppercase tracking-tight leading-none ${
                    selected ? textClass : 'text-text-tertiary'
                  }`}
                >
                  {bank.name}
                </span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )

  /* ── Passo 1: tela de escolha do tipo ──────────────────────────────── */
  if (kind === null && !editingId) {
    const choices: Array<{
      value: 'variable' | 'fixed' | 'income'
      title: string
      subtitle: string
      icon: React.ReactNode
      iconWrap: string
      hoverBorder: string
    }> = [
      {
        value: 'variable',
        title: 'Despesa variável',
        subtitle: 'Compra única, à vista ou parcelada',
        icon: (
          <svg className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
          </svg>
        ),
        iconWrap: 'bg-accent/10 text-accent',
        hoverBorder: 'hover:border-accent/50',
      },
      {
        value: 'fixed',
        title: 'Despesa fixa',
        subtitle: 'Conta que repete todo mês',
        icon: (
          <svg className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
          </svg>
        ),
        iconWrap: 'bg-warning/10 text-warning',
        hoverBorder: 'hover:border-warning/50',
      },
      {
        value: 'income',
        title: 'Receita',
        subtitle: 'Dinheiro que entra',
        icon: (
          <svg className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 19V5m0 14l-7-7m7 7l7-7" />
          </svg>
        ),
        iconWrap: 'bg-success/10 text-success',
        hoverBorder: 'hover:border-success/50',
      },
    ]

    return (
      <div className="animate-fade-in space-y-5 py-2" role="group" aria-label="Escolha o tipo de lançamento">
        <div className="text-center">
          <h3 className="text-lg font-semibold tracking-tight text-text-primary">
            O que você quer registrar?
          </h3>
          <p className="mt-1 text-[13px] text-text-tertiary">
            Escolha para começar — dá para trocar depois.
          </p>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-3">
          {choices.map((choice, i) => (
            <button
              key={choice.value}
              type="button"
              onClick={() => chooseKind(choice.value)}
              className={`animate-card-stagger group flex flex-col items-center gap-2.5 rounded-2xl border border-border bg-surface px-3 py-5 text-center transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none ${choice.hoverBorder}`}
              style={{ animationDelay: `${i * 70}ms` }}
              aria-label={choice.title}
            >
              <span className={`flex h-12 w-12 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-105 ${choice.iconWrap}`}>
                {choice.icon}
              </span>
              <span className="text-[14px] font-semibold tracking-tight text-text-primary">
                {choice.title}
              </span>
              <span className="text-[11.5px] leading-snug text-text-tertiary">
                {choice.subtitle}
              </span>
            </button>
          ))}
        </div>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Tipo — chip compacto da escolha do passo 1 (novo lançamento) */}
      {!editingId ? (
        <div className="flex items-center justify-between rounded-xl border border-border bg-surface-muted/60 px-3 py-2">
          <span className={`inline-flex items-center gap-1.5 text-[13px] font-semibold ${isIncome ? 'text-success' : isFixedExpense ? 'text-warning' : 'text-accent'}`}>
            <span className={`h-2 w-2 rounded-full ${isIncome ? 'bg-success' : isFixedExpense ? 'bg-warning' : 'bg-accent'}`} aria-hidden="true" />
            {isIncome ? 'Receita' : isFixedExpense ? 'Despesa fixa' : 'Despesa variável'}
          </span>
          <button
            type="button"
            onClick={() => setKind(null)}
            className="rounded-md px-2 py-1 text-[12px] font-medium text-text-tertiary transition-colors hover:text-accent focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none"
          >
            trocar
          </button>
        </div>
      ) : (
        <div className="flex items-center justify-between">
          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold ${
            isIncome ? 'bg-success/10 text-success' : 'bg-danger/10 text-danger'
          }`}>
            {isIncome ? 'Receita' : 'Despesa'}
          </span>
          <span className="text-xs text-accent font-medium animate-pulse">Editando</span>
        </div>
      )}

      {/* ── Seção 1: Identificação (Descrição → Detalhes) ── */}
      <SectionHeader title="O que foi" step={1} />

      {/* Valor em destaque */}
      <div className="pt-1 pb-2 text-center">
        <label htmlFor="transaction-amount" className="block text-[11px] font-semibold uppercase tracking-wider text-text-tertiary mb-2">
          {editingId ? 'Valor' : isIncome ? 'Valor recebido' : 'Valor da despesa'}
        </label>
        <div className="flex items-baseline justify-center gap-1.5">
          <span className={`text-xl font-semibold ${isIncome ? 'text-success' : 'text-text-tertiary'}`}>R$</span>
          <input
            id="transaction-amount"
            ref={amountRef}
            type="text"
            inputMode="decimal"
            value={form.amount}
            onChange={handleAmountChange}
            onBlur={() => setTouched({ ...touched, amount: true })}
            placeholder="0,00"
            autoComplete="off"
            required
            className={`w-full max-w-[220px] bg-transparent border-none px-1 py-0 text-center font-display text-4xl font-bold tracking-tight placeholder:text-text-tertiary/30 focus:outline-none focus:ring-0 ${
              isIncome ? 'text-success' : 'text-text-primary'
            } ${amountInvalid ? 'text-danger' : ''}`}
            aria-invalid={amountInvalid}
          />
        </div>
        <div className={`mx-auto mt-3 h-0.5 w-16 rounded-full transition-colors ${isIncome ? 'bg-success/40' : 'bg-accent/40'}`} />
      </div>

      {/* Descrição */}
      <div>
        <label htmlFor="transaction-description" className={labelClass}>Descrição</label>
        <input
          id="transaction-description"
          type="text"
          value={form.description}
          onChange={(e) => {
            setForm({ ...form, description: e.target.value })
            if (!touched.description) setTouched({ ...touched, description: true })
          }}
          onBlur={() => setTouched({ ...touched, description: true })}
          placeholder={isIncome ? 'Ex: Salário, freelas, aluguel recebido' : 'Ex: Compras do mês, conta de luz'}
          className={inputClass(descriptionInvalid)}
          required
          aria-invalid={descriptionInvalid}
        />
        {descriptionInvalid && (
          <p className="mt-1 text-[10px] text-danger">descrição é obrigatória</p>
        )}
      </div>

      {/* ── Seção 2: Origem (Como/quando) ── */}
      <SectionHeader title="Como e quando" step={2} />

      {/* Data + Categoria */}
      <div className="space-y-4">
        <div>
          <label htmlFor="transaction-date" className={labelClass}>{isIncome ? 'Data do recebimento' : 'Data'}</label>
          <input
            id="transaction-date"
            type="date"
            value={form.date}
            onChange={(e) => setForm({ ...form, date: e.target.value })}
            className={inputClass()}
            required
          />
        </div>

        <div>
          <label className={labelClass}>Categoria</label>
          <div className="flex flex-wrap gap-1.5">
            {categories.map((cat: string) => {
              const Icon = getCategoryIcon(cat, categoryIcons)
              return (
              <button
                key={cat}
                type="button"
                onClick={() => setForm({ ...form, category: cat as Category })}
                aria-pressed={form.category === cat}
                className={`${chipClass(form.category === cat)} inline-flex items-center gap-1.5`}
              >
                <Icon className="w-3 h-3" strokeWidth={2.5} />
                {cat}
              </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* ── Seção 3: Origem do dinheiro ── */}
      <SectionHeader title="Origem" step={3} />

      {/* Membro Responsável */}
      {members.length > 0 && (
        <div>
          <label className={labelClass}>{isIncome ? 'Quem recebeu?' : 'Quem pagou?'}</label>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setForm((f) => ({ ...f, memberId: undefined }))}
              className={`px-3 py-2 rounded-xl border text-xs font-semibold transition-all ${
                !form.memberId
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
                onClick={() => setForm((f) => ({ ...f, memberId: member.id }))}
                className={`flex items-center gap-2 px-3 py-2 rounded-xl border transition-all ${
                  form.memberId === member.id
                    ? 'border-accent bg-accent/10 shadow-sm'
                    : 'border-border bg-surface hover:border-text-tertiary/30'
                }`}
              >
                <div
                  className="w-6 h-6 rounded-full flex items-center justify-center shrink-0"
                  style={{ backgroundColor: member.color }}
                >
                  {renderAvatarContent(member.avatar, member.name)}
                </div>
                <span className={`text-xs font-medium truncate max-w-[100px] ${
                  form.memberId === member.id ? 'text-accent' : 'text-text-secondary'
                }`}>
                  {member.name}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* --- Conta de entrada (só receita) --- */}
      {isIncome && bankField}

      {/* --- Campos exclusivos de despesa --- */}
      {!isIncome && (
        <>
          {/* Método de Pagamento — despesa fixa não tem forma de pagamento:
              a conta é escolhida na hora de marcar como paga */}
          {!isFixedExpense ? (
            <div>
              <label className={labelClass}>Forma de pagamento</label>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, cardId: 'cash' as CardId }))}
                  className={`w-24 h-14 rounded-xl border-2 flex flex-col items-center justify-center gap-1 transition-all duration-200 ${
                    form.cardId === 'cash'
                      ? 'border-accent bg-accent/10 shadow-sm'
                      : 'border-border bg-surface-muted hover:border-text-tertiary/30'
                  }`}
                  aria-label="Selecionar Dinheiro, PIX ou Débito"
                  aria-pressed={form.cardId === 'cash'}
                >
                  <svg className={`w-5 h-5 ${form.cardId === 'cash' ? 'text-accent' : 'text-text-tertiary'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" />
                  </svg>
                  <span className={`text-[9px] font-bold uppercase tracking-tight leading-none ${form.cardId === 'cash' ? 'text-accent' : 'text-text-tertiary'}`}>
                    Dinheiro/PIX
                  </span>
                </button>

                {cards.map((card) => (
                  <CreditCard
                    key={card.id}
                    id={card.id}
                    name={card.name}
                    color={card.color}
                    isSelected={form.cardId === card.id}
                    onSelect={(id) => setForm((f) => ({ ...f, cardId: id as CardId }))}
                  />
                ))}
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-2.5 rounded-xl border border-dashed border-warning/30 bg-warning/[0.06] px-4 py-3">
              <svg className="mt-0.5 h-4 w-4 shrink-0 text-warning" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <p className="text-xs leading-relaxed text-text-secondary">
                <span className="font-semibold text-warning">Despesa fixa não tem forma de pagamento aqui.</span>{' '}
                A conta de pagamento é escolhida quando você marcar como paga.
              </p>
            </div>
          )}

          {/* Conta de origem: só quando o dinheiro sai da conta (dinheiro/PIX) */}
          {bankNeeded && bankField}

          {isCreditCard && (
            <div>
              <label className={labelClass}>Parcelas</label>
              <div className="flex flex-wrap gap-1.5">
                {INSTALLMENT_OPTIONS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setForm({ ...form, installments: n })}
                    aria-pressed={form.installments === n}
                    className={`min-w-[46px] ${chipClass(form.installments === n)}`}
                  >
                    {n === 1 ? 'À vista' : `${n}x`}
                  </button>
                ))}
              </div>
              {form.installments > 1 && amountCents > 0 && (
                <div className="mt-2 p-3 rounded-xl bg-accent/10 border border-accent/20">
                  <p className="text-xs text-accent">
                    <span className="font-semibold">{form.installments}x</span> de{' '}
                    <span className="font-display font-bold">{formatBRL(installmentValue)}</span>
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Vencimento */}
          {showDueDay && (
            <div>
              <label htmlFor="expense-due-day" className={labelClass}>Dia de vencimento</label>
              <select
                id="expense-due-day"
                value={form.dueDay}
                onChange={(e) => setForm({ ...form, dueDay: Number(e.target.value) })}
                className={inputClass()}
              >
                {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
                  <option key={d} value={d}>
                    Dia {d}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Conta Paga + Despesa Fixa */}
          <div className="grid grid-cols-2 gap-3">
            <label htmlFor="isPaid" className="flex items-center gap-3 p-3 rounded-xl border border-border hover:border-accent/50 cursor-pointer transition-all bg-surface">
              <input
                id="isPaid"
                type="checkbox"
                checked={form.isPaid}
                onChange={(e) => setForm({ ...form, isPaid: e.target.checked })}
                className="w-5 h-5 rounded border-border text-accent focus:ring-accent/30"
              />
              <div>
                <p className="text-sm font-medium text-text-primary">Conta paga</p>
                <p className="text-xs text-text-secondary">Já quitada</p>
              </div>
            </label>
            {form.cardId === 'cash' ? (
              <label htmlFor="isRecurring" className="flex items-center gap-3 p-3 rounded-xl border border-border hover:border-accent/50 cursor-pointer transition-all bg-surface">
                <input
                  id="isRecurring"
                  type="checkbox"
                  checked={form.isRecurring}
                  onChange={(e) => setForm({ ...form, isRecurring: e.target.checked })}
                  className="w-5 h-5 rounded border-border text-accent focus:ring-accent/30"
                />
                <div>
                  <p className="text-sm font-medium text-text-primary">Despesa fixa</p>
                  <p className="text-xs text-text-secondary">Recorrente todo mês</p>
                </div>
              </label>
            ) : (
              <div className="flex items-center gap-3 p-3 rounded-xl border border-border/40 bg-surface-muted opacity-50 cursor-not-allowed" title="Despesas fixas não se aplicam a cartão de crédito">
                <input
                  type="checkbox"
                  disabled
                  className="w-5 h-5 rounded border-border text-text-tertiary"
                />
                <div>
                  <p className="text-sm font-medium text-text-tertiary">Despesa fixa</p>
                  <p className="text-xs text-text-tertiary">Apenas para Dinheiro/Débito</p>
                </div>
              </div>
            )}
          </div>

          {/* Essencialidade do gasto */}
          <div>
            <label className={labelClass}>Essencialidade</label>
            <div className="flex gap-2">
              {ESSENTIALITY_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() =>
                    setForm((f) => ({
                      ...f,
                      essentiality: f.essentiality === opt.value ? null : opt.value,
                    }))
                  }
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-all ${
                    form.essentiality === opt.value
                      ? 'border-accent bg-accent/10 text-accent shadow-sm'
                      : 'border-border bg-surface text-text-tertiary hover:border-text-tertiary/30'
                  }`}
                >
                  <span>{opt.emoji}</span>
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Receita recorrente (opcional) */}
      {isIncome && (
        <label htmlFor="income-recurring" className="flex items-center gap-3 p-3 rounded-xl border border-border hover:border-success/50 cursor-pointer transition-all bg-surface">
          <input
            id="income-recurring"
            type="checkbox"
            checked={form.isRecurring}
            onChange={(e) => setForm({ ...form, isRecurring: e.target.checked })}
            className="w-5 h-5 rounded border-border text-success focus:ring-success/30"
          />
          <div>
            <p className="text-sm font-medium text-text-primary">Recebe todo mês</p>
            <p className="text-xs text-text-secondary">Entra nas projeções como receita recorrente</p>
          </div>
        </label>
      )}

      {/* Privacidade da transação */}
      <div>
        <label className={labelClass}>Quem pode ver?</label>
        <div className="flex gap-2">
          {PRIVACY_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setForm((f) => ({ ...f, scope: opt.value }))}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-all ${
                form.scope === opt.value
                  ? 'border-accent bg-accent/10 text-accent shadow-sm'
                  : 'border-border bg-surface text-text-tertiary hover:border-text-tertiary/30'
              }`}
            >
              <span>{opt.emoji}</span>
              <span>{opt.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Botões — fixo no rodapé do formulário */}
      <div className="sticky bottom-0 -mx-6 px-6 pt-3 pb-1 bg-surface/90 backdrop-blur-sm border-t border-border">
        <div className="flex gap-3">
          <button
            type="submit"
            disabled={!canSubmit || saving}
            className={`flex-1 py-3.5 px-6 rounded-xl text-white font-semibold active:scale-[0.98] transition-all shadow-lg text-sm disabled:opacity-40 disabled:cursor-not-allowed disabled:active:scale-100 flex items-center justify-center gap-2 ${
              isIncome
                ? 'bg-success hover:bg-success/90 shadow-success/25'
                : 'bg-accent hover:bg-accent/90 shadow-accent/25'
            }`}
          >
            {saving && (
              <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24" aria-hidden="true">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-90" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
              </svg>
            )}
            {saving
              ? 'Salvando…'
              : editingId
                ? 'Salvar Alterações'
                : isIncome
                  ? 'Adicionar Receita'
                  : 'Adicionar Despesa'}
          </button>
          {editingId && (
            <button
              type="button"
              onClick={cancelEdit}
              className="px-5 py-3.5 rounded-xl border border-border text-text-secondary hover:bg-surface-hover transition-all text-sm font-medium"
            >
              Cancelar
            </button>
          )}
        </div>
      </div>
    </form>
  )
}
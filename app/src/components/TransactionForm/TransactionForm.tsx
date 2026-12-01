import { useState, useEffect, useRef } from 'react'
import { AlertCircle, Plus, UserCheck } from 'lucide-react'
import { useExpenseStore } from '../../store/useExpenseStore'
import { useOptionalAuth } from '../../contexts/AuthContext'
import { parseBRL, formatBRL, getInstallmentValue, ESSENTIALITY_OPTIONS } from '../../utils/finance'
import type { Category, CardId, TransactionType, Member, MemberAvatar, Essentiality, Scope } from '../../utils/finance'
import { CreditCard } from '../CreditCard/CreditCard'
import { AvatarIcon } from '../AvatarIcon/AvatarIcon'
import { CATEGORY_ICON_CATALOG, getCategoryIcon, getCategoryType } from '../../utils/categoryIcons'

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

function getTodayLocalDate(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

function makeCurrentMonthDate(day: number): string {
  const now = new Date()
  const clamped = Math.max(1, Math.min(28, day))
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(clamped).padStart(2, '0')}`
}

type IncomeSchedule = 'once' | 'monthly' | 'split'

const INCOME_PRESETS = ['Salário', 'Adiantamento', 'Freela', 'Aluguel', 'Rendimentos'] as const

const INITIAL_FORM: FormState = {
  description: '',
  date: getTodayLocalDate(),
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
  const addExpenses = useExpenseStore((s) => s.addExpenses)
  const updateExpense = useExpenseStore((s) => s.updateExpense)
  const editingId = useExpenseStore((s) => s.editingId)
  const setEditingId = useExpenseStore((s) => s.setEditingId)
  const expenses = useExpenseStore((s) => s.expenses)
  const filters = useExpenseStore((s) => s.filters)
  const categories = useExpenseStore((s) => s.categories)
  const categoryIcons = useExpenseStore((s) => s.categoryIcons)
  const categoryTypes = useExpenseStore((s) => s.categoryTypes)
  const addCategory = useExpenseStore((s) => s.addCategory)
  const setCategoryIcon = useExpenseStore((s) => s.setCategoryIcon)
  const cards = useExpenseStore((s) => s.cards)
  const banks = useExpenseStore((s) => s.banks)
  const members = useExpenseStore((s) => s.members)
  const activeMemberId = useExpenseStore((s) => s.activeMemberId)
  const activeScope = useExpenseStore((s) => s.activeScope)
  const auth = useOptionalAuth()
  const authUser = auth?.user

  // No espaço Pessoal a pessoa logada entra sempre como responsável automaticamente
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

  const [inlineCatOpen, setInlineCatOpen] = useState(false)
  const [inlineCatName, setInlineCatName] = useState('')
  const [inlineCatIcon, setInlineCatIcon] = useState('alimentacao')
  const [showIconGrid, setShowIconGrid] = useState(false)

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
  const [incomeSchedule, setIncomeSchedule] = useState<IncomeSchedule>('once')
  const [splitDay1, setSplitDay1] = useState(5)
  const [splitDay2, setSplitDay2] = useState(20)
  const [splitRatio1, setSplitRatio1] = useState(50) // % na 1ª parcela (ex.: 50/50 ou 40/60)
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
          amount: formatBRL(expense.amount).replace(/[^\d.,]/g, ''),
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
      const expenseCats = categories.filter((c) => getCategoryType(c, categoryTypes) === 'expense')
      setForm((f) => ({
        ...INITIAL_FORM,
        scope: activeScope,
        memberId: activeScope === 'personal' ? personalResponsibleId : f.memberId,
        category: expenseCats[0] ?? '',
        cardId: (filters.cardId !== 'all' ? filters.cardId : f.cardId) || (cards[0]?.id ?? ''),
        bankId: '',
        isRecurring: false,
      }))
    }
  }, [editingId, expenses, filters.cardId, cards, banks, activeScope, personalResponsibleId])

  function handleAmountChange(e: React.ChangeEvent<HTMLInputElement>) {
    const raw = e.target.value
    if (!raw) {
      setForm({ ...form, amount: '' })
      return
    }
    // Em pt-BR o ponto (.) é separador de milhar (inclusive inserido pela própria máscara)
    // e a vírgula (,) é o separador decimal. Tratar ponto como decimal fazia "1.000" virar R$ 1,00.
    const cleaned = raw.replace(/[^\d.,]/g, '').replace(/\./g, '')
    if (!cleaned || cleaned === ',') {
      setForm({ ...form, amount: '' })
      return
    }

    const commaIdx = cleaned.indexOf(',')
    const rawInt = commaIdx >= 0 ? cleaned.slice(0, commaIdx) : cleaned
    const rawDec = commaIdx >= 0 ? cleaned.slice(commaIdx + 1).replace(/,/g, '').slice(0, 2) : undefined

    const intDigits = rawInt.replace(/^0+(?=\d)/, '') || '0'
    const normalized = rawDec !== undefined ? `${intDigits}.${rawDec}` : intDigits
    const num = parseFloat(normalized)
    if (isNaN(num) || num < 0) return
    // Limite de R$ 9.999.999,99
    if (num > 9999999.99) return

    // Máscara BRL em tempo real: agrupa milhares com ponto, mantém os decimais
    // exatamente como digitados. Ex: "1000" → "1.000"; "10000" → "10.000"; "1500,5" → "1.500,5"
    const intFmt = intDigits.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
    setForm({ ...form, amount: rawDec !== undefined ? `${intFmt},${rawDec}` : intFmt })
  }
  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const amountCents = parseBRL(form.amount.replace(/\./g, ''))
    if (!form.category.trim()) {
      setTouched((t) => ({ ...t, category: true }))
      return
    }
    if (!form.description.trim() || amountCents <= 0) return
    if (bankNeeded && !form.bankId) return
    if (saving) return

    setSaving(true)

    const showOriginSection = !isFixedExpense || (Boolean(editingId) && form.isPaid)

    // Receita não tem cartão: sempre Dinheiro/PIX/Débito.
    // Despesa fixa não paga não define pagamento/responsável no cadastro (vai na hora de pagar).
    const resolvedCardId =
      form.type === 'income' || !showOriginSection
        ? ('cash' as CardId)
        : form.cardId || (filters.cardId !== 'all' ? filters.cardId : '') || (cards[0]?.id ?? 'cash')

    // Contas à vista em dinheiro/PIX entram quitadas; cartão de crédito (fatura),
    // despesas fixas e parceladas entram pendentes até o pagamento.
    const isPaid =
      form.isPaid ||
      (resolvedCardId === 'cash' && !form.isRecurring && form.installments <= 1)

    const resolvedMemberId =
      activeScope === 'personal'
        ? personalResponsibleId
        : showOriginSection
          ? (form.memberId || undefined)
          : undefined

    const payload = {
      description: form.description.trim(),
      date: form.date,
      amount: amountCents,
      dueDay: form.dueDay,
      installments: form.installments,
      category: form.category,
      cardId: resolvedCardId,
      bankId: bankNeeded ? form.bankId : undefined,
      memberId: resolvedMemberId,
      isPaid,
      isRecurring: form.isRecurring,
      paidInstallments: isPaid ? form.installments : 0,
      type: form.type,
      essentiality: form.type === 'income' ? null : form.essentiality,
      tags: form.tags,
      scope: editingId ? form.scope : activeScope,
    }

    if (editingId) {
      updateExpense(editingId, payload)
    } else if (form.type === 'income' && incomeSchedule === 'split') {
      const part1Cents = Math.round((amountCents * splitRatio1) / 100)
      const part2Cents = amountCents - part1Cents
      const baseDesc = form.description.trim()
      addExpenses([
        {
          ...payload,
          description: `${baseDesc} (dia ${splitDay1})`,
          amount: part1Cents,
          date: makeCurrentMonthDate(splitDay1),
          dueDay: splitDay1,
          isRecurring: true,
          isPaid: false,
          paidInstallments: 0,
        },
        {
          ...payload,
          description: `${baseDesc} (dia ${splitDay2})`,
          amount: part2Cents,
          date: makeCurrentMonthDate(splitDay2),
          dueDay: splitDay2,
          isRecurring: true,
          isPaid: false,
          paidInstallments: 0,
        },
      ])
    } else if (form.type === 'income' && incomeSchedule === 'monthly') {
      addExpense({
        ...payload,
        date: makeCurrentMonthDate(form.dueDay),
        isRecurring: true,
        isPaid: false,
        paidInstallments: 0,
      })
    } else {
      addExpense(payload)
    }

    setForm({
      ...INITIAL_FORM,
      date: getTodayLocalDate(),
      scope: activeScope,
      memberId: activeScope === 'personal' ? personalResponsibleId : undefined,
      cardId: (filters.cardId !== 'all' ? filters.cardId : form.cardId) || (cards[0]?.id ?? ''),
    })
    setIncomeSchedule('once')
    setSplitDay1(5)
    setSplitDay2(20)
    setSplitRatio1(50)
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
      memberId: activeScope === 'personal' ? personalResponsibleId : undefined,
      cardId: (filters.cardId !== 'all' ? filters.cardId : form.cardId) || (cards[0]?.id ?? ''),
    })
    setTouched({ description: false, amount: false, bank: false, category: false, date: false })
    amountRef.current?.focus()
  }

  // Troca de tipo limpa os campos que não se aplicam ao novo tipo
  function changeType(next: TransactionType) {
    const nextCats = categories.filter((c) => getCategoryType(c, categoryTypes) === next)
    setInlineCatOpen(false)
    setInlineCatName('')
    setInlineCatIcon(next === 'income' ? 'carteira' : 'alimentacao')
    setShowIconGrid(false)
    setForm((f) => ({
      ...f,
      type: next,
      category: nextCats[0] ?? '',
      installments: next === 'income' ? 1 : f.installments,
      isPaid: next === 'income' ? false : f.isPaid,
      isRecurring: false,
      cardId: next === 'income' ? ('cash' as CardId) : f.cardId,
      essentiality: null,
      scope: activeScope,
      memberId: activeScope === 'personal' ? personalResponsibleId : f.memberId,
    }))
  }

  /**
   * Escolha do passo 1. Aplica o tipo no form antes de mostrar os campos.
   * Fixa: entra pendente, sem definir responsável ou pagamento até clicar em Pagar.
   */
  function chooseKind(next: 'variable' | 'fixed' | 'income') {
    setKind(next)
    if (next === 'fixed') {
      const expenseCats = categories.filter((c) => getCategoryType(c, categoryTypes) === 'expense')
      setInlineCatOpen(false)
      setInlineCatName('')
      setInlineCatIcon('alimentacao')
      setShowIconGrid(false)
      setForm((f) => ({
        ...f,
        type: 'expense' as const,
        category: expenseCats[0] ?? '',
        isRecurring: true,
        isPaid: false,
        cardId: 'cash' as CardId,
        bankId: '',
        memberId: activeScope === 'personal' ? personalResponsibleId : undefined,
        installments: 1,
      }))
    } else {
      changeType(next === 'income' ? 'income' : 'expense')
    }
  }

  const isIncome = form.type === 'income'
  const targetCatType: TransactionType = isIncome ? 'income' : 'expense'
  const typeCategories = categories.filter((c) => getCategoryType(c, categoryTypes) === targetCatType)
  const visibleCategories =
    editingId && form.category && !typeCategories.includes(form.category)
      ? [form.category, ...typeCategories]
      : typeCategories
  const categoryMissing = form.category.trim().length === 0
  const amountCents = parseBRL(form.amount.replace(/\./g, '').replace(',', '.'))
  const isFixedExpense = !isIncome && form.isRecurring
  const isCashPayment = form.cardId === 'cash'
  // Na despesa fixa, quem pagou e a forma de pagamento só aparecem ao clicar em Pagar
  // (ou ao editar uma despesa fixa já paga).
  const showOriginSection = !isFixedExpense || (Boolean(editingId) && form.isPaid)
  // Receita sempre pede a conta de entrada. Despesa só pede quando o pagamento sai da conta
  // (dinheiro/PIX) — no cartão o valor vai para a fatura. Despesa fixa escolhe ao pagar.
  const bankNeeded = isIncome || (isCashPayment && showOriginSection)
  const canSubmit =
    form.description.trim().length > 0 &&
    amountCents > 0 &&
    !categoryMissing &&
    (!bankNeeded || form.bankId.length > 0)
  const installmentValue = form.installments > 1 ? getInstallmentValue(amountCents, form.installments) : 0
  const isCreditCard = form.cardId !== 'cash'
  const showDueDay = !isIncome && (form.installments > 1 || form.isRecurring)

  // Validação visual em tempo real: só acusa depois do primeiro toque no campo
  const descriptionInvalid = touched.description && form.description.trim().length === 0
  const amountInvalid = touched.amount && amountCents <= 0
  const bankInvalid = touched.bank && bankNeeded && form.bankId.length === 0
  const categoryInvalid = (touched.category || visibleCategories.length === 0) && categoryMissing

  function handleCreateInlineCategory() {
    const trimmed = inlineCatName.trim()
    if (!trimmed) return
    const existing = categories.find((c) => c.toLowerCase() === trimmed.toLowerCase())
    if (existing) {
      if (getCategoryType(existing, categoryTypes) !== targetCatType) {
        useExpenseStore
          .getState()
          .addToast(
            `Já existe "${existing}" em ${targetCatType === 'income' ? 'despesas' : 'receitas'}. Use outro nome.`,
            'error'
          )
        return
      }
      setForm((f) => ({ ...f, category: existing }))
      setTouched((t) => ({ ...t, category: false }))
      setInlineCatName('')
      setInlineCatOpen(false)
      setShowIconGrid(false)
      return
    }
    const created = addCategory(trimmed, targetCatType)
    if (!created) return
    setCategoryIcon(trimmed, inlineCatIcon)
    setForm((f) => ({ ...f, category: trimmed }))
    setTouched((t) => ({ ...t, category: false }))
    setInlineCatName('')
    setInlineCatOpen(false)
    setShowIconGrid(false)
  }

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
        {isIncome && !editingId && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {INCOME_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setForm((f) => ({
                    ...f,
                    description: preset,
                    dueDay: preset === 'Salário' ? 5 : f.dueDay,
                  }))
                  if (preset === 'Salário' && incomeSchedule === 'once') {
                    setIncomeSchedule('monthly')
                  }
                }}
                className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors ${
                  form.description === preset
                    ? 'border-success bg-success/10 text-success'
                    : 'border-border bg-surface text-text-secondary hover:border-success/40 hover:text-success'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ── Seção 2: Origem (Como/quando) ── */}
      <SectionHeader title="Como e quando" step={2} />

      {/* Frequência de Receita (fácil para Salário em 1× ou 2× no mês) */}
      {isIncome && !editingId && (
        <div className="space-y-3">
          <label className={labelClass}>Como você recebe?</label>
          <div className="grid grid-cols-3 gap-1.5">
            {[
              { id: 'once' as const, label: 'Única', hint: 'Entrada avulsa' },
              { id: 'monthly' as const, label: '1× por mês', hint: 'Todo mês' },
              { id: 'split' as const, label: '2× por mês', hint: 'Ex: dia 5 e 20' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={incomeSchedule === opt.id}
                onClick={() => {
                  setIncomeSchedule(opt.id)
                  setForm((f) => ({
                    ...f,
                    isRecurring: opt.id !== 'once',
                    dueDay: opt.id === 'monthly' ? (f.dueDay || 5) : f.dueDay,
                  }))
                }}
                className={`rounded-xl border px-2.5 py-2 text-left transition-all ${
                  incomeSchedule === opt.id
                    ? 'border-success bg-success/10 text-success shadow-sm'
                    : 'border-border bg-surface text-text-secondary hover:border-text-tertiary/40'
                }`}
              >
                <span className="block text-xs font-semibold">{opt.label}</span>
                <span className="block text-[10px] opacity-75">{opt.hint}</span>
              </button>
            ))}
          </div>

          {incomeSchedule === 'monthly' && (
            <div>
              <label htmlFor="income-monthly-day" className={labelClass}>Dia do recebimento</label>
              <select
                id="income-monthly-day"
                value={form.dueDay}
                onChange={(e) => {
                  const day = Number(e.target.value)
                  setForm((f) => ({ ...f, dueDay: day, date: makeCurrentMonthDate(day), isRecurring: true }))
                }}
                className={inputClass()}
              >
                {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
                  <option key={d} value={d}>
                    Todo dia {d}
                  </option>
                ))}
              </select>
            </div>
          )}

          {incomeSchedule === 'split' && (
            <div className="rounded-xl border border-success/25 bg-success/5 p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-success">Divisão mensal</span>
                <div className="flex gap-1">
                  {[50, 40, 60].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => setSplitRatio1(pct)}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border transition-colors ${
                        splitRatio1 === pct
                          ? 'border-success bg-success text-white'
                          : 'border-border bg-surface text-text-secondary hover:border-success/40'
                      }`}
                    >
                      {pct}% / {100 - pct}%
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-lg bg-surface border border-border p-2.5 space-y-1.5">
                  <label htmlFor="income-split-day-1" className="block text-[10px] font-semibold uppercase tracking-wider text-text-tertiary">
                    1ª parte ({splitRatio1}%)
                  </label>
                  <select
                    id="income-split-day-1"
                    value={splitDay1}
                    onChange={(e) => setSplitDay1(Number(e.target.value))}
                    className="w-full rounded-lg border border-border bg-surface-muted px-2 py-1.5 text-xs font-medium text-text-primary focus:outline-none focus:border-success"
                  >
                    {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
                      <option key={d} value={d}>
                        Dia {d}
                      </option>
                    ))}
                  </select>
                  <p className="text-xs font-bold text-success tabular-nums">
                    {formatBRL(Math.round((amountCents * splitRatio1) / 100))}
                  </p>
                </div>

                <div className="rounded-lg bg-surface border border-border p-2.5 space-y-1.5">
                  <label htmlFor="income-split-day-2" className="block text-[10px] font-semibold uppercase tracking-wider text-text-tertiary">
                    2ª parte ({100 - splitRatio1}%)
                  </label>
                  <select
                    id="income-split-day-2"
                    value={splitDay2}
                    onChange={(e) => setSplitDay2(Number(e.target.value))}
                    className="w-full rounded-lg border border-border bg-surface-muted px-2 py-1.5 text-xs font-medium text-text-primary focus:outline-none focus:border-success"
                  >
                    {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
                      <option key={d} value={d}>
                        Dia {d}
                      </option>
                    ))}
                  </select>
                  <p className="text-xs font-bold text-success tabular-nums">
                    {formatBRL(amountCents - Math.round((amountCents * splitRatio1) / 100))}
                  </p>
                </div>
              </div>
              <p className="text-[11px] text-text-secondary">
                Cria automaticamente 2 entradas recorrentes (dia {splitDay1} e dia {splitDay2}) no fluxo de caixa.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Data + Categoria */}
      <div className="space-y-4">
        {(!isIncome || editingId || incomeSchedule === 'once') && (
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
        )}

        <div>
          <label className={labelClass}>
            Categoria de {isIncome ? 'receita' : 'despesa'}
            <span className="ml-1.5 text-danger" aria-hidden="true">*</span>
            {categoryInvalid && (
              <span className="ml-2 text-[10px] font-medium normal-case tracking-normal text-danger">
                anexe ou crie uma categoria
              </span>
            )}
          </label>

          {visibleCategories.length === 0 && (
            <div
              role="alert"
              className="mb-2.5 flex items-start gap-2 rounded-xl border border-warning/40 bg-warning/10 px-3.5 py-2.5 text-xs text-text-primary"
            >
              <AlertCircle size={15} className="mt-0.5 shrink-0 text-warning" />
              <span>
                Nenhuma categoria de <strong>{isIncome ? 'receita' : 'despesa'}</strong> cadastrada ainda.
                Crie e anexe uma categoria abaixo para conseguir registrar.
              </span>
            </div>
          )}

          <div className="flex flex-wrap gap-1.5">
            {visibleCategories.map((cat: string) => {
              const Icon = getCategoryIcon(cat, categoryIcons)
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setForm({ ...form, category: cat as Category })
                    setTouched((t) => ({ ...t, category: true }))
                  }}
                  aria-pressed={form.category === cat}
                  className={`${chipClass(form.category === cat)} inline-flex items-center gap-1.5`}
                >
                  <Icon className="w-3 h-3" strokeWidth={2.5} />
                  {cat}
                </button>
              )
            })}
            <button
              type="button"
              onClick={() => {
                setInlineCatOpen((open) => !open)
                setShowIconGrid(false)
              }}
              aria-expanded={inlineCatOpen || visibleCategories.length === 0}
              className="inline-flex items-center gap-1 rounded-lg border border-dashed border-accent/50 bg-accent/5 px-3 py-1.5 text-xs font-semibold text-accent transition-colors hover:bg-accent/10"
            >
              <Plus size={12} strokeWidth={2.5} />
              Nova categoria
            </button>
          </div>

          {visibleCategories.length > 0 && categoryMissing && (
            <p className={`mt-1.5 text-[11px] ${touched.category ? 'text-danger font-medium' : 'text-text-tertiary'}`}>
              É necessário anexar uma categoria de {isIncome ? 'receita' : 'despesa'} antes de salvar.
            </p>
          )}

          {(inlineCatOpen || visibleCategories.length === 0) && (
            <div
              role="region"
              aria-label="Criar nova categoria"
              className="mt-2.5 space-y-2.5 rounded-xl border border-border bg-surface-muted/70 p-3"
            >
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowIconGrid((v) => !v)}
                  title="Escolher ícone da categoria"
                  aria-label="Escolher ícone da categoria"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-text-secondary hover:border-accent hover:text-accent transition-colors"
                >
                  {(() => {
                    const ChosenIcon = CATEGORY_ICON_CATALOG.find((o) => o.key === inlineCatIcon)?.icon
                    return ChosenIcon ? <ChosenIcon size={16} /> : <Plus size={16} />
                  })()}
                </button>
                <input
                  type="text"
                  value={inlineCatName}
                  onChange={(e) => setInlineCatName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      handleCreateInlineCategory()
                    }
                  }}
                  placeholder={isIncome ? 'Ex: Salário, Freelance, Reembolso...' : 'Ex: Mercado, Transporte, Luz...'}
                  aria-label="Nome da nova categoria"
                  className="flex-1 min-w-0 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs text-text-primary placeholder:text-text-tertiary focus:border-accent focus:outline-none"
                />
                <button
                  type="button"
                  disabled={!inlineCatName.trim()}
                  onClick={handleCreateInlineCategory}
                  className="shrink-0 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-white hover:bg-accent-hover disabled:opacity-40 transition-colors"
                >
                  Criar e anexar
                </button>
                {visibleCategories.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setInlineCatOpen(false)
                      setShowIconGrid(false)
                    }}
                    className="shrink-0 rounded-lg px-2 py-1.5 text-xs text-text-tertiary hover:text-text-primary"
                  >
                    Cancelar
                  </button>
                )}
              </div>

              {showIconGrid && (
                <div className="grid grid-cols-8 gap-1 rounded-lg border border-border bg-surface p-1.5 max-h-32 overflow-y-auto scrollbar-thin">
                  {CATEGORY_ICON_CATALOG.map(({ key, label, icon: Icon }) => (
                    <button
                      key={key}
                      type="button"
                      title={label}
                      aria-label={label}
                      onClick={() => {
                        setInlineCatIcon(key)
                        setShowIconGrid(false)
                      }}
                      className={`flex h-8 w-8 items-center justify-center rounded-md transition-colors ${
                        inlineCatIcon === key
                          ? 'bg-accent text-white'
                          : 'text-text-secondary hover:bg-surface-muted'
                      }`}
                    >
                      <Icon size={15} />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ── Seção 3: Origem do dinheiro (oculto no cadastro de despesa fixa) ── */}
      {showOriginSection && (
        <>
          <SectionHeader title="Origem" step={3} />

          {/* Membro Responsável */}
          {activeScope === 'personal' ? (
            <div>
              <label className={labelClass}>{isIncome ? 'Quem recebeu?' : 'Responsável'}</label>
              <div className="inline-flex items-center gap-2 rounded-xl border border-accent/30 bg-accent/8 px-3 py-2">
                {personalMember ? (
                  <div
                    className="w-6 h-6 rounded-full flex items-center justify-center shrink-0"
                    style={{ backgroundColor: personalMember.color }}
                  >
                    {renderAvatarContent(personalMember.avatar, personalMember.name)}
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

          {/* --- Método de pagamento (despesa variável ou fixa já paga) --- */}
          {!isIncome && (
            <>
              <div>
                <label className={labelClass}>Forma de pagamento</label>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, cardId: 'cash' as CardId }))}
                    className={`w-[108px] aspect-[1.586] shrink-0 rounded-2xl border-2 flex flex-col items-center justify-center gap-1 transition-all duration-200 ${
                      form.cardId === 'cash'
                        ? 'border-accent bg-accent/10 shadow-sm -translate-y-0.5'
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
                      onSelect={(id) => setForm((f) => ({ ...f, cardId: id as CardId, installments: isFixedExpense ? 1 : f.installments }))}
                    />
                  ))}
                </div>
              </div>

              {/* Conta de origem: só quando o dinheiro sai da conta (dinheiro/PIX) */}
              {bankNeeded && bankField}
            </>
          )}
        </>
      )}

      {/* --- Detalhes exclusivos de despesa --- */}
      {!isIncome && (
        <>
          {isFixedExpense && !showOriginSection && (
            <p className="rounded-xl border border-warning/25 bg-warning/5 px-3.5 py-2.5 text-xs text-text-secondary">
              Quem pagou e a forma de pagamento serão escolhidos depois, ao clicar em <strong className="text-text-primary">Pagar</strong>.
            </p>
          )}

          {isCreditCard && !isFixedExpense && (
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

      {/* Receita recorrente (apenas ao editar uma receita existente) */}
      {isIncome && editingId && (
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
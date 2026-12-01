import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  CreditCard,
  Landmark,
  LayoutGrid,
  Lock,
  Play,
  Plus,
  ReceiptText,
  Sparkles,
  UserRound,
  Users,
  Wallet,
} from 'lucide-react'
import { ManagerShell } from '../ManagerShell/ManagerShell'
import { TransactionDemo } from './TransactionDemo'
import { AvatarIcon } from '../AvatarIcon/AvatarIcon'
import { CardArt } from '../CardArt/CardArt'
import { updateDisplayName, updateMyProfile } from '../../lib/profile'
import { syncMyMemberProfile } from '../../lib/onboarding'
import { supabase } from '../../lib/supabase'
import { buildInviteLink } from '../../lib/invite'
import { useExpenseStore } from '../../store/useExpenseStore'
import {
  FEMALE_AVATARS,
  MALE_AVATARS,
  MEMBER_COLORS,
  type MemberAvatar,
} from '../../utils/finance'

export interface OnboardingTourProps {
  onFinish: () => void
  /** nome de quem está entrando, se já vier preenchido */
  displayName?: string | null
  /** nome da residência em que o usuário acabou de entrar */
  householdName?: string | null
  /** código real de convite da residência para exibir/copiar no passo final */
  inviteCode?: string | null
  /** id da residência atual para registrar o integrante imediatamente */
  householdId?: string | null
  /** true quando entrou por link/código de convite */
  invited?: boolean
  /** true = não grava no banco nem cria contas reais; usado em Rever tour no Perfil */
  preview?: boolean
  /** avisa o App quando o usuário define o nome pela primeira vez */
  onProfileSaved?: (displayName: string) => void
}

const DEMO_MS = 7000

const POPULAR_BANKS = [
  { name: 'C6 Bank', color: '#18181b' },
  { name: 'Nubank', color: '#820ad1' },
  { name: 'Itaú', color: '#003c7e' },
  { name: 'Inter', color: '#ff7a00' },
  { name: 'Banco do Brasil', color: '#eab308' },
  { name: 'Caixa', color: '#0f6fb8' },
]

interface Step {
  id: 'identity' | 'scope' | 'tabs' | 'setup' | 'done'
  icon: typeof Wallet
  title: string
  text: string
}

const STEPS: Step[] = [
  {
    id: 'identity',
    icon: Sparkles,
    title: 'Primeiro, como podemos te chamar?',
    text: 'Personalize seu nome, cor e avatar para aparecer nas despesas da casa.',
  },
  {
    id: 'scope',
    icon: Users,
    title: 'Teste ao vivo: Casa vs. Pessoal',
    text: 'Alterne abaixo entre os dois espaços e veja na hora como seus gastos ficam separados.',
  },
  {
    id: 'tabs',
    icon: LayoutGrid,
    title: 'Explore as quatro abas do app',
    text: 'Toque em cada aba abaixo para testar o que ela controla no dia a dia.',
  },
  {
    id: 'setup',
    icon: Landmark,
    title: 'Conecte suas contas e cartões',
    text: 'Marque os bancos que você usa para já começar com conta + cartão prontos — ou faça depois.',
  },
  {
    id: 'done',
    icon: Check,
    title: 'Tudo pronto para começar!',
    text: 'Sua casa já está configurada. Veja um resumo rápido e convide quem mora com você.',
  },
]

const AVATAR_CHOICES: MemberAvatar[] = [
  MALE_AVATARS[0],
  FEMALE_AVATARS[0],
  MALE_AVATARS[1],
  FEMALE_AVATARS[1],
  MALE_AVATARS[2],
  FEMALE_AVATARS[2],
]

export function OnboardingTour({
  onFinish,
  displayName,
  householdName,
  inviteCode,
  householdId,
  invited = false,
  preview = false,
  onProfileSaved,
}: OnboardingTourProps) {
  const existingBanks = useExpenseStore((s) => s.banks)
  const existingCards = useExpenseStore((s) => s.cards)
  const existingMembers = useExpenseStore((s) => s.members)
  const addBank = useExpenseStore((s) => s.addBank)
  const addCard = useExpenseStore((s) => s.addCard)

  const [index, setIndex] = useState(0)

  // ── Passo 1: Identidade dinâmica (nome, cor, avatar) ──
  const [nameInput, setNameInput] = useState(displayName?.trim() || '')
  const [selectedColor, setSelectedColor] = useState<string>(MEMBER_COLORS[0])
  const [selectedAvatar, setSelectedAvatar] = useState<MemberAvatar>(AVATAR_CHOICES[0])
  const [nameError, setNameError] = useState<string | null>(null)
  const [savingIdentity, setSavingIdentity] = useState(false)
  const [identitySaved, setIdentitySaved] = useState(Boolean(displayName?.trim()))

  // ── Passo 2: Simulador interativo Casa vs Pessoal ──
  const [demoScope, setDemoScope] = useState<'house' | 'personal'>('house')

  // ── Passo 3: Explorador clicável das 4 abas ──
  const [demoTab, setDemoTab] = useState<'overview' | 'fixed' | 'cards' | 'banks'>('overview')
  const [demoFixedPaid, setDemoFixedPaid] = useState(false)

  // ── Passo 4: Setup rápido de contas + demo interativo de lançamento ──
  const [pickedBanks, setPickedBanks] = useState<{ name: string; color: string }[]>([])
  const [customBankName, setCustomBankName] = useState('')
  const [linkCardToo, setLinkCardToo] = useState(true)
  const [setupApplied, setSetupApplied] = useState(false)
  const [showDemo, setShowDemo] = useState(false)
  const [progress, setProgress] = useState(0)
  const [playing, setPlaying] = useState(true)
  const rafRef = useRef<number | null>(null)
  const startedAt = useRef<number>(0)

  // ── Passo 5: Copiar link real da casa ──
  const [copiedInvite, setCopiedInvite] = useState(false)

  const step = STEPS[index]
  const isLast = index === STEPS.length - 1
  const cleanUserName = nameInput.trim() || 'Você'
  const firstName = cleanUserName.split(' ')[0]

  useEffect(() => {
    if (!showDemo || !playing) return
    const loop = () => {
      const elapsed = performance.now() - startedAt.current
      const t = (elapsed % DEMO_MS) / DEMO_MS
      setProgress(t)
      rafRef.current = requestAnimationFrame(loop)
    }
    rafRef.current = requestAnimationFrame(loop)
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
    }
  }, [showDemo, playing])

  const persistIdentity = async (): Promise<boolean> => {
    const clean = nameInput.trim()
    if (!clean) {
      if (!preview) {
        setNameError('Digite seu nome para personalizarmos a casa com você.')
        return false
      }
      return true
    }
    setNameError(null)
    if (preview) return true

    setSavingIdentity(true)
    try {
      await updateDisplayName(clean).catch(() => {})
      await updateMyProfile({ avatar: selectedAvatar ?? null, color: selectedColor }).catch(() => {})
      await supabase.auth.updateUser({ data: { display_name: clean } }).catch(() => {})
      await syncMyMemberProfile(householdId ?? undefined, {
        name: clean,
        color: selectedColor,
        avatar: selectedAvatar,
      })
      setIdentitySaved(true)
      onProfileSaved?.(clean)
      return true
    } finally {
      setSavingIdentity(false)
    }
  }

  const applySelectedBanks = () => {
    if (preview || setupApplied || pickedBanks.length === 0) return
    const existingBankNames = new Set(existingBanks.map((b) => b.name.trim().toLowerCase()))
    const existingCardNames = new Set(existingCards.map((c) => c.name.trim().toLowerCase()))
    for (const item of pickedBanks) {
      const key = item.name.trim().toLowerCase()
      let bankId = existingBanks.find((b) => b.name.trim().toLowerCase() === key)?.id
      if (!existingBankNames.has(key)) {
        const created = addBank({ name: item.name, color: item.color })
        bankId = created.id
        existingBankNames.add(key)
      }
      if (linkCardToo && !existingCardNames.has(key)) {
        addCard({ name: item.name, color: item.color, bankId })
        existingCardNames.add(key)
      }
    }
    setSetupApplied(true)
  }

  const togglePopularBank = (bank: { name: string; color: string }) => {
    setPickedBanks((prev) =>
      prev.some((b) => b.name.toLowerCase() === bank.name.toLowerCase())
        ? prev.filter((b) => b.name.toLowerCase() !== bank.name.toLowerCase())
        : [...prev, bank]
    )
  }

  const addCustomBankChip = () => {
    const clean = customBankName.trim()
    if (!clean) return
    if (!pickedBanks.some((b) => b.name.toLowerCase() === clean.toLowerCase())) {
      setPickedBanks((prev) => [...prev, { name: clean, color: '#0ea5e9' }])
    }
    setCustomBankName('')
  }

  const finish = async () => {
    if (!preview && !identitySaved && nameInput.trim()) {
      await persistIdentity()
    }
    if (!preview && pickedBanks.length > 0 && !setupApplied) {
      applySelectedBanks()
    }
    onFinish()
  }

  const next = async () => {
    if (step.id === 'identity') {
      const ok = await persistIdentity()
      if (!ok) return
    }
    if (step.id === 'setup') {
      applySelectedBanks()
    }
    if (isLast) {
      await finish()
      return
    }
    setIndex((i) => Math.min(i + 1, STEPS.length - 1))
  }

  const back = () => setIndex((i) => Math.max(i - 1, 0))

  const resolvedHouseTitle = useMemo(() => {
    if (householdName && !householdName.toLowerCase().includes('minha casa')) {
      return householdName
    }
    if (nameInput.trim() && !invited) return `Casa do ${firstName}`
    return householdName || 'Sua residência'
  }, [householdName, nameInput, firstName, invited])

  const copyRealInvite = async () => {
    if (!inviteCode) return
    const url = buildInviteLink(inviteCode, resolvedHouseTitle)
    try {
      await navigator.clipboard.writeText(url)
      setCopiedInvite(true)
      window.setTimeout(() => setCopiedInvite(false), 2000)
    } catch {
      // ignora em navegadores sem clipboard
    }
  }

  const body = useMemo(() => {
    if (step.id === 'identity') {
      return (
        <div className="space-y-4 py-1">
          {invited && (
            <div className="flex items-center justify-center">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/25 bg-accent/10 px-3 py-1 text-[11px] font-semibold text-accent">
                <Users size={12} />
                Você entrou em {resolvedHouseTitle}
              </span>
            </div>
          )}

          {/* Prévia ao vivo do participante na casa */}
          <div className="flex items-center gap-3.5 rounded-2xl border border-border bg-surface-muted/60 p-3.5">
            <div
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl p-1.5 shadow-xs transition-colors"
              style={{
                backgroundColor: `${selectedColor}22`,
                boxShadow: `inset 0 0 0 2px ${selectedColor}66`,
              }}
            >
              <AvatarIcon type={selectedAvatar} className="h-full w-full" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] uppercase tracking-wider text-text-tertiary font-medium">
                {resolvedHouseTitle}
              </p>
              <p className="text-base font-semibold text-text-primary truncate">
                {nameInput.trim() || 'Seu nome aparece aqui'}
              </p>
            </div>
            <span
              className="h-3 w-3 rounded-full shrink-0"
              style={{ backgroundColor: selectedColor }}
              aria-hidden="true"
            />
          </div>

          {/* Input de nome com foco automático */}
          <div>
            <label htmlFor="onboarding-name" className="block text-[11px] font-semibold uppercase tracking-wider text-text-secondary mb-1.5">
              Seu nome ou apelido
            </label>
            <input
              id="onboarding-name"
              type="text"
              autoFocus
              value={nameInput}
              onChange={(e) => {
                setNameInput(e.target.value)
                if (nameError) setNameError(null)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  void next()
                }
              }}
              placeholder="Ex.: Arthur, Beatriz..."
              className="w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm text-text-primary placeholder:text-text-tertiary focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
            />
            {nameError && (
              <p role="alert" className="mt-1.5 text-xs text-danger">
                {nameError}
              </p>
            )}
          </div>

          {/* Seletor rápido de Avatar e Cor */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-text-secondary mb-1.5">
                Escolha um avatar
              </span>
              <div className="flex flex-wrap gap-1.5">
                {AVATAR_CHOICES.map((av) => (
                  <button
                    key={av}
                    type="button"
                    onClick={() => setSelectedAvatar(av)}
                    aria-pressed={selectedAvatar === av}
                    aria-label={`Selecionar avatar ${av}`}
                    className={`h-9 w-9 rounded-xl p-1 border transition-all ${
                      selectedAvatar === av
                        ? 'border-accent bg-accent/10 scale-105 shadow-xs'
                        : 'border-border bg-surface-muted hover:border-border-strong'
                    }`}
                  >
                    <AvatarIcon type={av} className="h-full w-full" />
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-text-secondary mb-1.5">
                Sua cor na casa
              </span>
              <div className="flex flex-wrap gap-2 pt-1">
                {MEMBER_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setSelectedColor(c)}
                    aria-pressed={selectedColor === c}
                    aria-label={`Selecionar cor ${c}`}
                    className={`h-7 w-7 rounded-full border-2 transition-transform ${
                      selectedColor === c ? 'border-text-primary scale-115 shadow-xs' : 'border-transparent hover:scale-105'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      )
    }

    if (step.id === 'scope') {
      return (
        <div className="flex flex-col items-center gap-4 py-1">
          {/* Switch clicável real */}
          <div className="inline-flex rounded-xl border border-border bg-surface-muted p-1">
            {([
              { id: 'house' as const, label: 'Casa', icon: Users },
              { id: 'personal' as const, label: 'Pessoal', icon: Lock },
            ]).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDemoScope(opt.id)}
                aria-pressed={demoScope === opt.id}
                className={`flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-all ${
                  demoScope === opt.id
                    ? 'bg-surface text-accent shadow-sm'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                <opt.icon size={13} />
                {opt.label}
              </button>
            ))}
          </div>

          {/* Simulação viva dos lançamentos no escopo selecionado */}
          <div className="w-full rounded-2xl border border-border bg-surface-muted/50 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-text-primary">
                {demoScope === 'house'
                  ? `${resolvedHouseTitle} · Visível para todos da casa`
                  : `Espaço Pessoal de ${firstName} · Só você vê`}
              </span>
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                demoScope === 'house' ? 'bg-accent/10 text-accent' : 'bg-emerald-500/10 text-emerald-700'
              }`}>
                {demoScope === 'house' ? 'Compartilhado' : 'Privado 🔒'}
              </span>
            </div>

            {demoScope === 'house' ? (
              <div className="space-y-1.5">
                {[
                  { desc: 'Mercado do mês', who: firstName, val: '-R$ 420,00', self: true },
                  { desc: 'Conta de luz', who: existingMembers.find((m) => m.name !== cleanUserName)?.name ?? 'Familiar', val: '-R$ 195,40', self: false },
                ].map((row) => (
                  <div key={row.desc} className="flex items-center justify-between rounded-xl border border-border bg-surface px-3 py-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface-muted p-0.5">
                        {row.self ? <AvatarIcon type={selectedAvatar} /> : <UserRound size={12} className="text-text-tertiary" />}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-text-primary truncate">{row.desc}</p>
                        <p className="text-[10px] text-text-tertiary">Pago por {row.who}</p>
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-danger tabular-nums">{row.val}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-surface px-3 py-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                      <Lock size={12} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-text-primary truncate">Meu cartão / gasto pessoal</p>
                      <p className="text-[10px] text-text-tertiary">Outros membros da casa nunca enxergam aqui</p>
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-text-primary tabular-nums">-R$ 89,90</span>
                </div>
              </div>
            )}
          </div>
        </div>
      )
    }

    if (step.id === 'tabs') {
      return (
        <div className="space-y-3 py-1">
          <div className="grid grid-cols-4 gap-1 rounded-xl border border-border bg-surface-muted p-1">
            {([
              { id: 'overview' as const, label: 'Geral' },
              { id: 'fixed' as const, label: 'Fixas' },
              { id: 'cards' as const, label: 'Cartões' },
              { id: 'banks' as const, label: 'Bancos' },
            ]).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setDemoTab(t.id)}
                aria-pressed={demoTab === t.id}
                className={`rounded-lg py-2 text-xs font-semibold transition-all ${
                  demoTab === t.id ? 'bg-accent text-white shadow-sm' : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="rounded-2xl border border-border bg-surface-muted/40 p-4 min-h-[155px] flex flex-col justify-center">
            {demoTab === 'overview' && (
              <div className="space-y-3">
                <p className="text-xs text-text-secondary">
                  Consolida <strong className="text-text-primary">receitas, despesas, saldo, calendário e orçamentos</strong> do mês em um só lugar.
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { label: 'Receitas', val: 'R$ 5.400,00', cls: 'text-success' },
                    { label: 'Despesas', val: 'R$ 3.120,00', cls: 'text-danger' },
                    { label: 'Saldo', val: 'R$ 2.280,00', cls: 'text-success' },
                  ].map((k) => (
                    <div key={k.label} className="rounded-xl border border-border bg-surface p-2.5">
                      <span className="text-[10px] uppercase text-text-tertiary block">{k.label}</span>
                      <span className={`text-xs font-bold tabular-nums ${k.cls}`}>{k.val}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {demoTab === 'fixed' && (
              <div className="space-y-3">
                <p className="text-xs text-text-secondary">
                  Aluguel, internet, energia: toque no botão para testar como você marca uma conta fixa paga no mês.
                </p>
                <div className="flex items-center justify-between rounded-xl border border-border bg-surface px-3 py-2.5">
                  <div>
                    <p className={`text-xs font-semibold ${demoFixedPaid ? 'line-through text-text-tertiary' : 'text-text-primary'}`}>
                      Internet Fibra · Vence dia 10
                    </p>
                    <p className="text-[11px] text-text-tertiary tabular-nums">R$ 119,90/mês</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDemoFixedPaid((p) => !p)}
                    className={`rounded-lg px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                      demoFixedPaid
                        ? 'bg-emerald-500/15 text-emerald-700'
                        : 'bg-accent text-white hover:bg-accent-hover'
                    }`}
                  >
                    {demoFixedPaid ? 'Paga ✓' : 'Marcar paga'}
                  </button>
                </div>
              </div>
            )}

            {demoTab === 'cards' && (
              <div className="flex flex-col sm:flex-row items-center gap-4">
                <div className="w-40 shrink-0">
                  <CardArt
                    flippable
                    card={{
                      id: 'demo-card',
                      name: pickedBanks[0]?.name ?? 'C6 Bank',
                      color: pickedBanks[0]?.color ?? '#18181b',
                      limitCents: 600000,
                      closingDay: 5,
                      dueDay: 12,
                    }}
                  />
                </div>
                <div className="text-xs text-text-secondary space-y-1">
                  <p className="font-semibold text-text-primary">Clique no cartão ao lado para girar!</p>
                  <p>
                    Você acompanha fatura, limite usado, compras parceladas e compara gastos entre cartões.
                  </p>
                </div>
              </div>
            )}

            {demoTab === 'banks' && (
              <div className="space-y-2.5">
                <p className="text-xs text-text-secondary">
                  Cada banco mostra o saldo real na conta e já integra o cartão da mesma instituição (ex.: C6, Nubank).
                </p>
                <div className="flex items-center justify-between rounded-xl border border-border bg-surface p-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 shrink-0">
                      <CardArt
                        variant="micro"
                        card={{ id: 'demo-c6', name: 'C6 Bank', color: '#18181b' }}
                      />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-text-primary">C6 Bank · Conta + Cartão</p>
                      <p className="text-[11px] text-text-tertiary tabular-nums">Saldo: R$ 2.500 · Fatura: R$ 820</p>
                    </div>
                  </div>
                  <span className="text-xs font-bold text-success tabular-nums">Livre: R$ 1.680</span>
                </div>
              </div>
            )}
          </div>
        </div>
      )
    }

    if (step.id === 'setup') {
      return (
        <div className="space-y-3 py-1">
          <div className="flex flex-wrap gap-2">
            {POPULAR_BANKS.map((bank) => {
              const selected = pickedBanks.some((b) => b.name.toLowerCase() === bank.name.toLowerCase())
              return (
                <button
                  key={bank.name}
                  type="button"
                  onClick={() => togglePopularBank(bank)}
                  aria-pressed={selected}
                  className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-xs font-medium transition-all ${
                    selected
                      ? 'border-accent bg-accent/10 text-accent font-semibold shadow-xs'
                      : 'border-border bg-surface text-text-primary hover:border-border-strong'
                  }`}
                >
                  <span className="w-8 shrink-0">
                    <CardArt variant="micro" card={{ id: bank.name, name: bank.name, color: bank.color }} />
                  </span>
                  <span>{bank.name}</span>
                  {selected && <Check size={13} strokeWidth={3} />}
                </button>
              )
            })}
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={customBankName}
              onChange={(e) => setCustomBankName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  addCustomBankChip()
                }
              }}
              placeholder="Outro banco ou cartão (ex.: Santander, BTG...)"
              className="flex-1 rounded-xl border border-border bg-surface px-3 py-2 text-xs text-text-primary placeholder:text-text-tertiary focus:border-accent focus:outline-none"
            />
            <button
              type="button"
              onClick={addCustomBankChip}
              disabled={!customBankName.trim()}
              className="inline-flex items-center gap-1 rounded-xl border border-border bg-surface-muted px-3 py-2 text-xs font-semibold text-text-primary hover:border-accent/40 disabled:opacity-40"
            >
              <Plus size={13} /> Incluir
            </button>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-text-secondary cursor-pointer select-none">
            <input
              type="checkbox"
              checked={linkCardToo}
              onChange={(e) => setLinkCardToo(e.target.checked)}
              className="accent-accent rounded"
            />
            <CreditCard size={13} className="text-accent" />
            <span>Criar também cartão de crédito integrado para cada banco selecionado</span>
          </label>

          {/* Demo opcional interativa de lançamento */}
          <div className="pt-1 border-t border-border/60">
            <button
              type="button"
              onClick={() => {
                startedAt.current = performance.now()
                setProgress(0)
                setPlaying(true)
                setShowDemo((v) => !v)
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:text-accent-hover"
            >
              <Play size={12} />
              {showDemo ? 'Ocultar prévia de lançamento' : 'Ver prévia animada: como lançar um gasto em segundos'}
            </button>
            {showDemo && (
              <div className="mt-2.5 space-y-2">
                <TransactionDemo progress={progress} />
                <div className="flex justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      startedAt.current = performance.now()
                      setPlaying((p) => !p)
                    }}
                    className="rounded-lg border border-border px-2.5 py-1 text-[11px] text-text-secondary hover:bg-surface-hover"
                  >
                    {playing ? 'Pausar' : 'Continuar'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )
    }

    // step.id === 'done'
    return (
      <div className="space-y-3.5 py-1">
        <div className="rounded-2xl border border-success/25 bg-success/5 p-3.5 flex items-center gap-3">
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl p-1"
            style={{ backgroundColor: `${selectedColor}22`, boxShadow: `inset 0 0 0 1.5px ${selectedColor}66` }}
          >
            <AvatarIcon type={selectedAvatar} className="h-full w-full" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-text-primary truncate">
              {cleanUserName} em {resolvedHouseTitle}
            </p>
            <p className="text-[11px] text-text-secondary">
              {pickedBanks.length > 0
                ? `${pickedBanks.length} conta(s)${linkCardToo ? ' e cartão(ões) integrados' : ''} configurados`
                : 'Pronto para lançar sua primeira receita ou despesa'}
            </p>
          </div>
          <span className="rounded-full bg-success/15 px-2.5 py-0.5 text-[10px] font-semibold text-success">
            Configurado
          </span>
        </div>

        {inviteCode && (
          <div className="rounded-xl border border-border bg-surface-muted p-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold text-text-primary">Convidar pessoas para {resolvedHouseTitle}</p>
                <p className="text-[11px] text-text-tertiary">Código da residência: <code className="font-mono font-semibold text-text-primary">{inviteCode}</code></p>
              </div>
              <button
                type="button"
                onClick={() => void copyRealInvite()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-accent hover:border-accent/40 transition-colors shrink-0"
              >
                {copiedInvite ? <Check size={13} /> : <Copy size={13} />}
                {copiedInvite ? 'Link copiado!' : 'Copiar link'}
              </button>
            </div>
          </div>
        )}

        <div className="rounded-xl border border-border bg-surface p-3">
          <p className="text-[11px] font-semibold mb-1 flex items-center gap-1.5 text-text-primary">
            <ReceiptText size={12} className="text-accent" /> Dica inicial
          </p>
          <p className="text-[11px] text-text-secondary leading-relaxed">
            Use o botão <strong className="text-text-primary">Registrar Transação</strong> para lançar seu saldo inicial ou uma conta do mês. Você pode rever este tour quando quiser em <strong className="text-text-primary">Perfil</strong>.
          </p>
        </div>
      </div>
    )
  }, [
    step.id,
    invited,
    resolvedHouseTitle,
    selectedColor,
    selectedAvatar,
    nameInput,
    nameError,
    demoScope,
    firstName,
    existingMembers,
    cleanUserName,
    demoTab,
    demoFixedPaid,
    pickedBanks,
    customBankName,
    linkCardToo,
    showDemo,
    progress,
    playing,
    inviteCode,
    copiedInvite,
  ])

  return (
    <>
      <div
        className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm transition-opacity duration-300"
        aria-hidden="true"
      />

      <ManagerShell
        isOpen
        title="Primeiros passos"
        subtitle={preview ? 'Prévia interativa do tour' : 'Configuração inicial personalizada'}
        accent="#d4603a"
        icon={<Sparkles size={16} />}
        onClose={() => void finish()}
        maxWidth="max-w-2xl"
      >
        <div className="flex flex-col gap-3.5">
          {/* Barra de progresso clicável entre etapas já alcançadas */}
          <div className="flex items-center gap-1.5">
            {STEPS.map((s, i) => (
              <span
                key={s.id}
                className="h-1.5 flex-1 rounded-full transition-colors"
                style={{
                  backgroundColor:
                    i < index
                      ? 'var(--color-accent)'
                      : i === index
                        ? 'color-mix(in srgb, var(--color-accent) 60%, transparent)'
                        : 'var(--color-border)',
                }}
              />
            ))}
          </div>

          <div className="flex items-start gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-accent/10 text-accent">
              <step.icon size={15} />
            </span>
            <div>
              <h3 className="text-base font-semibold leading-tight text-text-primary">{step.title}</h3>
              <p className="text-xs text-text-secondary leading-snug mt-0.5">{step.text}</p>
            </div>
          </div>

          <div className="min-h-[210px]">{body}</div>

          <div className="flex items-center justify-between border-t border-border pt-3">
            <button
              type="button"
              onClick={() => void finish()}
              className="rounded-xl px-3 py-2 text-xs text-text-secondary hover:bg-surface-hover"
            >
              {preview ? 'Fechar' : 'Pular'}
            </button>
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-text-tertiary tabular-nums">
                {index + 1} de {STEPS.length}
              </span>
              {index > 0 && (
                <button
                  type="button"
                  onClick={back}
                  className="flex items-center gap-1 rounded-xl border border-border px-3 py-2 text-xs hover:bg-surface-hover"
                >
                  <ChevronLeft size={14} /> Voltar
                </button>
              )}
              <button
                type="button"
                disabled={savingIdentity}
                onClick={() => void next()}
                className="flex items-center gap-1 rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white hover:bg-accent-hover disabled:opacity-60"
              >
                {savingIdentity
                  ? 'Salvando...'
                  : isLast
                    ? 'Começar a usar'
                    : step.id === 'identity'
                      ? 'Salvar e continuar'
                      : 'Próximo'}
                {!isLast && !savingIdentity && <ChevronRight size={14} />}
              </button>
            </div>
          </div>
        </div>
      </ManagerShell>
    </>
  )
}

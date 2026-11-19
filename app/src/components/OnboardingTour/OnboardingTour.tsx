import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Wallet,
  Users,
  UserRound,
  Sparkles,
  ReceiptText,
  Tag,
  Store,
  ArrowRight,
  MousePointer2,
} from 'lucide-react'
import { ManagerShell } from '../ManagerShell/ManagerShell'
import { TransactionDemo } from './TransactionDemo'

export interface OnboardingTourProps {
  onFinish: () => void
  /** nome de quem está entrando, para a saudação */
  displayName?: string | null
  /** true = não grava "já vi"; usado na prévia pelo perfil */
  preview?: boolean
}

const DEMO_MS = 7000

interface Step {
  id: string
  icon: typeof Wallet
  title: string
  text: string
}

const STEPS: Step[] = [
  {
    id: 'welcome',
    icon: Sparkles,
    title: 'Bem-vindo ao Home Finance',
    text: 'Em 1 minuto você aprende o essencial: registrar despesas, separar a casa do que é só seu e acompanhar o mês. Dá para rever quando quiser, em Perfil.',
  },
  {
    id: 'tabs',
    icon: ReceiptText,
    title: 'O dia a dia fica em três abas',
    text: 'Geral mostra o mês inteiro (saldo, despesas e gráficos). Fixas controla as contas que repetem todo mês. Cartões acompanha as compras parceladas.',
  },
  {
    id: 'register',
    icon: Wallet,
    title: 'Registrar uma despesa',
    text: 'O botão Nova despesa fica sempre à mão. Descrição, valor, categoria e de onde saiu o dinheiro — veja abaixo como fica.',
  },
  {
    id: 'scope',
    icon: Users,
    title: 'Casa e Pessoal',
    text: 'No topo da barra lateral você troca entre Casa e Pessoal. Tudo o que é Pessoal só você vê; o que é da Casa todos da família acompanham.',
  },
  {
    id: 'cards',
    icon: Store,
    title: 'Bancos, cartões e categorias',
    text: 'Cadastre suas contas e cartões para o saldo por banco ficar certo. Cada pessoa pode ter as próprias categorias, do seu jeito.',
  },
  {
    id: 'house',
    icon: Users,
    title: 'A casa é compartilhada',
    text: 'Em Casa você convida a família com um código, define quem é dono e quem é membro, e gerencia o perfil de cada pessoa.',
  },
  {
    id: 'done',
    icon: UserRound,
    title: 'Tudo pronto',
    text: 'Comece pela primeira despesa. Se esquecer algo, abra Perfil e toque em Rever o tour — ou assista ao vídeo quando quiser.',
  },
]

const CAPABILITIES = [
  { icon: ReceiptText, label: 'Despesas e receitas', hint: 'o mês inteiro em uma tela' },
  { icon: Wallet, label: 'Saldo por banco', hint: 'sem precisar abrir o app do banco' },
  { icon: Store, label: 'Cartões e parcelas', hint: 'quanto falta pagar de cada compra' },
  { icon: Users, label: 'Casa compartilhada', hint: 'cada um com seu login' },
  { icon: UserRound, label: 'Pessoal de cada um', hint: 'só o dono vê' },
  { icon: Tag, label: 'Categorias próprias', hint: 'do jeito da sua família' },
]

function Welcome({ displayName }: { displayName?: string | null }) {
  const firstName = displayName?.trim().split(' ')[0]
  return (
    <div className="flex flex-col items-center text-center gap-4 py-2">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-accent/10 text-accent">
        <Sparkles size={26} />
      </div>
      <div>
        <h3 className="text-lg font-semibold leading-snug">
          {firstName ? `Oi, ${firstName}!` : 'Bem-vindo!'}
        </h3>
        <p className="mt-1 text-xs text-text-secondary max-w-sm">
          Este app junta as contas da casa e o dinheiro de cada pessoa. Antes de começar, veja o que
          ele faz.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2 w-full max-w-md">
        {CAPABILITIES.map((c) => (
          <div
            key={c.label}
            className="flex items-start gap-2 rounded-xl border border-border bg-surface-muted p-2.5 text-left"
          >
            <c.icon size={14} className="mt-0.5 shrink-0 text-accent" />
            <span className="leading-tight">
              <span className="block text-xs font-semibold">{c.label}</span>
              <span className="block text-[11px] text-text-tertiary">{c.hint}</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

function ScopeSwitch() {
  return (
    <div className="flex flex-col items-center gap-4 py-2">
      <div className="inline-flex rounded-xl border border-border bg-surface-muted p-1">
        <span className="rounded-lg bg-surface px-4 py-1.5 text-xs font-semibold shadow-sm flex items-center gap-1.5">
          <Users size={13} /> Casa
        </span>
        <span className="flex items-center gap-1.5 px-4 py-1.5 text-xs text-text-secondary">
          <UserRound size={13} /> Pessoal
        </span>
      </div>
      <div className="grid w-full max-w-md gap-2">
        <div className="rounded-xl border border-border p-3">
          <p className="text-xs font-semibold flex items-center gap-1.5">
            <Users size={13} className="text-accent" /> Casa
          </p>
          <p className="mt-1 text-[11px] text-text-secondary">
            Contas da família: mercado, aluguel, luz. Todo mundo que mora com você vê — útil para
            saber quem pagou o quê.
          </p>
        </div>
        <div className="rounded-xl border border-border p-3">
          <p className="text-xs font-semibold flex items-center gap-1.5">
            <UserRound size={13} className="text-accent" /> Pessoal
          </p>
          <p className="mt-1 text-[11px] text-text-secondary">
            Seus gastos e contas só suas. O banco garante o sigilo: ninguém da casa consegue abrir
            esses lançamentos.
          </p>
        </div>
      </div>
      <p className="text-[11px] text-text-tertiary flex items-center gap-1">
        Troca no topo da barra lateral <ArrowRight size={11} /> vale em todas as telas e cálculos
      </p>
    </div>
  )
}

function CapabilityGrid() {
  return (
    <div className="grid grid-cols-2 gap-2">
      {CAPABILITIES.map((c) => (
        <div key={c.label} className="rounded-xl border border-border bg-surface-muted p-3">
          <c.icon size={14} className="text-accent" />
          <p className="mt-1.5 text-xs font-semibold leading-tight">{c.label}</p>
          <p className="text-[11px] text-text-tertiary leading-tight">{c.hint}</p>
        </div>
      ))}
    </div>
  )
}

function Done() {
  return (
    <div className="flex flex-col items-center gap-3 py-2 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-success/10 text-success">
        <Sparkles size={22} />
      </div>
      <p className="text-xs text-text-secondary max-w-sm">
        A primeira coisa a fazer é lançar uma despesa de verdade. Depois cadastre seu banco em
        <span className="font-semibold text-text-primary"> Bancos</span> para o saldo ficar exato.
      </p>
      <div className="w-full rounded-xl border border-border bg-surface-muted p-3 text-left">
        <p className="text-[11px] font-semibold mb-1.5">Sugestão de primeiros passos</p>
        <ol className="text-[11px] text-text-secondary space-y-1">
          <li>1. Lance uma despesa do mês</li>
          <li>2. Cadastre seus bancos e cartões</li>
          <li>3. Convide a família em Casa</li>
        </ol>
      </div>
      <div className="w-full rounded-xl border border-border p-3 text-left">
        <p className="text-[11px] font-semibold mb-1.5 flex items-center gap-1.5">
          <ReceiptText size={12} className="text-accent" /> Como registrar, em 10 segundos
        </p>
        <video
          className="w-full rounded-lg border border-border"
          src="/onboarding.mp4"
          autoPlay
          loop
          muted
          playsInline
          aria-label="Animação mostrando como registrar uma despesa"
        />
      </div>
    </div>
  )
}

export function OnboardingTour({ onFinish, displayName, preview = false }: OnboardingTourProps) {
  const [index, setIndex] = useState(0)
  const [progress, setProgress] = useState(0)
  const [playing, setPlaying] = useState(true)
  const rafRef = useRef<number | null>(null)
  const startedAt = useRef<number>(0)

  const step = STEPS[index]
  const isLast = index === STEPS.length - 1

  // A cena de registro toca sozinha e volta ao início uma vez, para dar tempo de ler.
  useEffect(() => {
    if (step.id !== 'register' || !playing) return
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
  }, [step.id, playing])

  const finish = () => onFinish()

  const next = () => (isLast ? finish() : setIndex((i) => Math.min(i + 1, STEPS.length - 1)))
  const back = () => setIndex((i) => Math.max(i - 1, 0))

  const body = useMemo(() => {
    if (step.id === 'welcome') return <Welcome displayName={displayName} />
    if (step.id === 'register') {
      return (
        <div className="flex flex-col gap-2">
          <TransactionDemo progress={progress} />
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                startedAt.current = performance.now()
                setPlaying((p) => !p)
              }}
              className="rounded-lg border border-border px-2.5 py-1 text-[11px] text-text-secondary hover:bg-surface-hover"
            >
              {playing ? 'Pausar' : 'Reproduzir'}
            </button>
            <button
              type="button"
              onClick={() => {
                startedAt.current = performance.now()
                setProgress(0)
                setPlaying(true)
              }}
              className="rounded-lg border border-border px-2.5 py-1 text-[11px] text-text-secondary hover:bg-surface-hover"
            >
              Ver de novo
            </button>
          </div>
        </div>
      )
    }
    if (step.id === 'scope') return <ScopeSwitch />
    if (step.id === 'cards') return <CapabilityGrid />
    if (step.id === 'house') {
      return (
        <div className="flex flex-col gap-2">
          <div className="rounded-xl border border-border bg-surface-muted p-3">
            <p className="text-[11px] font-semibold">Código de convite</p>
            <div className="mt-1 flex items-center gap-2">
              <code className="rounded-lg bg-surface px-2 py-1 text-sm font-mono tracking-widest">
                HF-4K2P
              </code>
              <span className="text-[11px] text-text-tertiary">
                a pessoa cria a conta e digita esse código
              </span>
            </div>
          </div>
          <div className="rounded-xl border border-border p-3 space-y-1.5">
            {[
              { name: 'Você', role: 'Dono', icon: Users },
              { name: 'Familiar', role: 'Membro', icon: UserRound },
            ].map((p) => (
              <div
                key={p.name}
                className="flex items-center justify-between rounded-lg bg-surface-muted px-2.5 py-2"
              >
                <span className="flex items-center gap-2 text-xs">
                  <p.icon size={12} className="text-accent" /> {p.name}
                </span>
                <span className="text-[11px] text-text-tertiary">{p.role}</span>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-text-tertiary">
            O dono pode editar o nome, remover alguém e passar a posse da casa.
          </p>
        </div>
      )
    }
    if (step.id === 'done') return <Done />
    if (step.id === 'tabs') {
      return (
        <div className="flex flex-col gap-2">
          <div className="inline-flex rounded-xl border border-border bg-surface-muted p-1 mx-auto">
            {['Geral', 'Fixas', 'Cartões'].map((t, i) => (
              <span
                key={t}
                className={`rounded-lg px-3 py-1.5 text-xs ${
                  i === 0 ? 'bg-surface font-semibold shadow-sm' : 'text-text-secondary'
                }`}
              >
                {t}
              </span>
            ))}
          </div>
          <div className="grid gap-2">
            {[
              ['Geral', 'Saldo, despesas do mês, gráficos e a lista completa.'],
              ['Fixas', 'Aluguel, luz, internet: marca como paga e o mês seguinte já vem pronto.'],
              ['Cartões', 'Compras parceladas com o valor de cada parcela e o que falta pagar.'],
            ].map(([t, d]) => (
              <div key={t} className="rounded-xl border border-border p-2.5">
                <p className="text-xs font-semibold">{t}</p>
                <p className="text-[11px] text-text-secondary leading-snug">{d}</p>
              </div>
            ))}
          </div>
        </div>
      )
    }
    return null
  }, [step.id, progress, playing, displayName])

  // Animated cursor: only visible on steps that point to specific UI elements
  const showCursor = step.id === 'register' || step.id === 'tabs' || step.id === 'scope'
  const [cursorPos, setCursorPos] = useState({ x: 50, y: 50 })
  const cursorRaf = useRef<number | null>(null)

  useEffect(() => {
    if (!showCursor) return
    let frame = 0
    const animate = () => {
      frame += 0.015
      // Gentle figure-8 / orbit motion within the modal area
      const x = 50 + Math.sin(frame) * 18
      const y = 55 + Math.cos(frame * 1.3) * 12
      setCursorPos({ x, y })
      cursorRaf.current = requestAnimationFrame(animate)
    }
    cursorRaf.current = requestAnimationFrame(animate)
    return () => {
      if (cursorRaf.current) cancelAnimationFrame(cursorRaf.current)
    }
  }, [showCursor])

  return (
    <>
      {/* Blur overlay — behind ManagerShell (z-50) but in front of page content */}
      <div
        className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm transition-opacity duration-300"
        aria-hidden="true"
      />

      {/* Animated cursor guide — only on relevant steps, above ManagerShell */}
      {showCursor && (
        <div
          className="pointer-events-none fixed z-[10001] transition-all duration-75 ease-linear"
          style={{
            left: `${cursorPos.x}%`,
            top: `${cursorPos.y}%`,
            transform: 'translate(-50%, -50%)',
          }}
          aria-hidden="true"
        >
          <div className="relative">
            <MousePointer2
              size={28}
              className="text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.5)] animate-pulse"
              strokeWidth={1.8}
            />
            <span className="absolute -bottom-1 -right-1 h-3 w-3 rounded-full bg-accent shadow-[0_0_12px_var(--color-accent)] animate-ping" />
          </div>
        </div>
      )}

      <ManagerShell
        isOpen
        title="Como funciona"
        subtitle={preview ? 'Prévia do tour' : 'Tour de boas-vindas'}
        accent="#d4603a"
        icon={<Sparkles size={16} />}
        onClose={finish}
        maxWidth="max-w-2xl"
      >
      <div className="flex flex-col gap-3">
        {/* progresso */}
        <div className="flex items-center gap-1.5">
          {STEPS.map((s, i) => (
            <span
              key={s.id}
              className="h-1 flex-1 rounded-full transition-colors"
              style={{
                backgroundColor:
                  i < index
                    ? 'var(--color-accent)'
                    : i === index
                      ? 'color-mix(in srgb, var(--color-accent) 55%, transparent)'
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
            <h3 className="text-base font-semibold leading-tight">{step.title}</h3>
            <p className="text-xs text-text-secondary leading-snug mt-0.5">{step.text}</p>
          </div>
        </div>

        <div className="min-h-[190px]">{body}</div>

        <div className="flex items-center justify-between border-t border-border pt-3">
          <button
            type="button"
            onClick={finish}
            className="rounded-xl px-3 py-2 text-xs text-text-secondary hover:bg-surface-hover"
          >
            {preview ? 'Fechar' : 'Pular tour'}
          </button>
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-text-tertiary">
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
              onClick={next}
              className="flex items-center gap-1 rounded-xl bg-accent px-3.5 py-2 text-xs font-semibold text-white hover:bg-accent-hover"
            >
              {isLast ? 'Começar a usar' : 'Próximo'}
              {!isLast && <ChevronRight size={14} />}
            </button>
          </div>
        </div>
      </div>
    </ManagerShell>
  </>
  )
}

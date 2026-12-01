import { useState } from 'react'
import { formatBRL, type CreditCardDef } from '../../utils/finance'

interface CardArtProps {
  card: CreditCardDef
  className?: string
  /**
   * 'full' mostra chip EMV, contactless, emblema geométrico, fechamento/vencimento e reflexo metálico.
   * 'mini' mantém o gradiente rico + micro-chip + nome em branco, legível em ~56-70px.
   * 'micro' exibe apenas a silhueta tátil do cartão (gradiente + chip + emblema, sem texto) para ícones ~36-44px.
   */
  variant?: 'full' | 'mini' | 'micro'
  /** Permite clicar/tocar no cartão para girar em 3D e visualizar o verso com limites e datas reais. */
  flippable?: boolean
}

/**
 * Arte do cartão inspirada em cartões fintech táteis (Uiverse), sempre com texto branco legível
 * sobre a cor cadastrada e proporção real ISO (85,6 × 54 mm).
 */
export function CardArt({ card, className = '', variant = 'full', flippable = false }: CardArtProps) {
  const [flipped, setFlipped] = useState(false)

  const text = 'text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]'
  const textSoft = 'text-white/85 drop-shadow-[0_1px_1px_rgba(0,0,0,0.35)]'

  /* ── Micro: silhueta tátil sem texto (~40px) quando o nome já aparece ao lado ── */
  if (variant === 'micro') {
    return (
      <div className={`@container ${className}`}>
        <div
          className="relative aspect-[1.586] w-full overflow-hidden rounded-[6px] ring-1 ring-white/25"
          style={{
            background: `linear-gradient(140deg, ${card.color} 0%, ${card.color}e6 55%, ${card.color}b8 100%)`,
            boxShadow: `0 4px 10px -6px ${card.color}cc, inset 0 1px 0 rgba(255,255,255,0.32)`,
          }}
        >
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 20% -20%, rgba(255,255,255,0.36), transparent 58%),' +
                'linear-gradient(180deg, rgba(0,0,0,0) 40%, rgba(0,0,0,0.26) 100%)',
            }}
          />
          {/* Chip dourado */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-[10cqw] top-[18cqw] h-[20cqw] w-[26cqw] rounded-[1.5px] ring-1 ring-black/15"
            style={{
              background: 'linear-gradient(135deg, #fef3c7 0%, #d9b45a 100%)',
            }}
          />
          {/* Emblema geométrico */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-[10cqw] bottom-[16cqw] flex items-center"
          >
            <span className="h-[14cqw] w-[14cqw] rounded-full bg-white/35" />
            <span className="-ml-[5cqw] h-[14cqw] w-[14cqw] rounded-full bg-white/60" />
          </span>
        </div>
      </div>
    )
  }

  /* ── Mini: gradiente com micro-chip discreto + nome centralizado em branco ── */
  if (variant === 'mini') {
    return (
      <div className={`@container ${className}`}>
        <div
          className="relative flex aspect-[1.586] w-full items-end overflow-hidden rounded-xl p-[7cqw] ring-1 ring-white/20"
          style={{
            background: `linear-gradient(145deg, ${card.color} 0%, ${card.color}e6 55%, ${card.color}b8 100%)`,
            boxShadow: `0 6px 14px -8px ${card.color}cc, inset 0 1px 0 rgba(255,255,255,0.28)`,
          }}
        >
          {/* Véu sutil na base garante contraste do texto branco em cores claras */}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 20% -20%, rgba(255,255,255,0.34), transparent 56%),' +
                'linear-gradient(180deg, rgba(0,0,0,0) 35%, rgba(0,0,0,0.28) 100%)',
            }}
          />
          {/* Micro-chip discreto no topo esquerdo */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-[7cqw] top-[12cqw] h-[14cqw] w-[20cqw] rounded-[2px] opacity-90"
            style={{
              background: 'linear-gradient(135deg, #fef3c7 0%, #d9b45a 100%)',
            }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-[7cqw] top-[12cqw] flex items-center"
          >
            <span className="h-[8cqw] w-[8cqw] rounded-full bg-white/30" />
            <span className="-ml-[3cqw] h-[8cqw] w-[8cqw] rounded-full bg-white/50" />
          </span>
          <span
            className={`relative w-full truncate font-semibold leading-[1.1] ${text}`}
            style={{ fontSize: 'clamp(8px, 10.5cqw, 14px)' }}
          >
            {card.name}
          </span>
        </div>
      </div>
    )
  }

  const frontFace = (
    <div
      className="relative aspect-[1.586] w-full overflow-hidden rounded-2xl ring-1 ring-white/25"
      style={{
        background: `linear-gradient(135deg, ${card.color} 0%, ${card.color}e8 52%, ${card.color}b8 100%)`,
        boxShadow: `0 12px 24px -10px ${card.color}cc, inset 0 1px 0 rgba(255,255,255,0.35)`,
      }}
    >
      {/* Camadas de profundidade: orbes difusos, vinheta de contraste e reflexo metálico animado */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 14% -10%, rgba(255,255,255,0.38), transparent 48%),' +
            'radial-gradient(circle at 92% 96%, rgba(255,255,255,0.18), transparent 45%),' +
            'linear-gradient(180deg, rgba(0,0,0,0.02) 0%, rgba(0,0,0,0.28) 100%)',
        }}
      />
      <div className="card-art-sheen pointer-events-none absolute inset-0" />

      {/* Ornamento discreto no canto superior direito */}
      <div className="pointer-events-none absolute -right-[8cqw] -top-[10cqw] h-[38cqw] w-[38cqw] rounded-full border border-white/15 bg-white/[0.04]" />

      <div className="relative flex h-full flex-col justify-between p-[6.5cqw]">
        {/* Topo: Chip EMV detalhado à esquerda · Contactless + Emblema à direita */}
        <div className="flex items-start justify-between gap-2">
          <div
            className="relative h-[15cqw] w-[21cqw] overflow-hidden rounded-[3px] ring-1 ring-black/20"
            style={{
              background: 'linear-gradient(135deg, #fef3c7 0%, #e5be60 48%, #a67c22 100%)',
              boxShadow: 'inset 0 1px 1px rgba(255,255,255,0.6)',
            }}
          >
            <div className="absolute inset-x-[3cqw] top-[4.5cqw] h-px bg-black/25" />
            <div className="absolute inset-x-[3cqw] bottom-[4.5cqw] h-px bg-black/25" />
            <div className="absolute inset-y-[3cqw] left-[7cqw] w-px bg-black/20" />
            <div className="absolute inset-y-[3cqw] right-[7cqw] w-px bg-black/20" />
            <div className="absolute left-1/2 top-1/2 h-[5cqw] w-[7cqw] -translate-x-1/2 -translate-y-1/2 rounded-[1.5px] border border-black/20" />
          </div>

          <div className="flex items-center gap-[2.5cqw]">
            <svg
              viewBox="0 0 24 24"
              className={`h-[11cqw] w-[11cqw] ${textSoft}`}
              fill="none"
              stroke="currentColor"
              strokeWidth={2.2}
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M8 6a9 9 0 0 1 0 12" />
              <path d="M13 8.5a5.5 5.5 0 0 1 0 7" />
            </svg>
            <span className="inline-flex items-center" aria-hidden="true">
              <span className="h-[8.5cqw] w-[8.5cqw] rounded-full bg-white/30 backdrop-blur-[2px]" />
              <span className="-ml-[3.2cqw] h-[8.5cqw] w-[8.5cqw] rounded-full bg-white/50 ring-1 ring-white/30" />
            </span>
          </div>
        </div>

        {/* Rodapé: Créditos + Nome em branco + Fechamento/Vencimento discretos */}
        <div className="min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p
              className={`uppercase tracking-[0.16em] leading-none font-medium ${textSoft}`}
              style={{ fontSize: 'clamp(6px, 6.2cqw, 11px)' }}
            >
              Crédito
            </p>
            {(card.closingDay || card.dueDay) && (
              <span
                className="rounded-full bg-black/20 px-[2.5cqw] py-[0.8cqw] font-medium text-white/90 backdrop-blur-[2px] tabular-nums leading-none"
                style={{ fontSize: 'clamp(6px, 5.6cqw, 10px)' }}
              >
                {card.closingDay ? `F ${card.closingDay}` : ''}
                {card.closingDay && card.dueDay ? ' · ' : ''}
                {card.dueDay ? `V ${card.dueDay}` : ''}
              </span>
            )}
          </div>
          <p
            className={`mt-[2.2cqw] truncate font-semibold leading-tight tracking-tight ${text}`}
            style={{ fontSize: 'clamp(10px, 10cqw, 22px)' }}
          >
            {card.name}
          </p>
        </div>
      </div>
    </div>
  )

  if (!flippable) {
    return <div className={`@container ${className}`}>{frontFace}</div>
  }

  return (
    <div className={`@container ${className}`}>
      <button
        type="button"
        onClick={() => setFlipped((prev) => !prev)}
        aria-pressed={flipped}
        aria-label={`Cartão ${card.name} — clique para virar e ver detalhes`}
        title={flipped ? 'Ver frente do cartão' : 'Virar cartão para ver fechamento, vencimento e limite'}
        className="group relative block w-full aspect-[1.586] perspective-1000 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-2xl cursor-pointer"
      >
        <div
          className={`relative h-full w-full preserve-3d transition-transform duration-500 ease-out ${
            flipped ? 'rotate-y-180' : ''
          }`}
        >
          {/* Frente */}
          <div className="absolute inset-0 backface-hidden">{frontFace}</div>

          {/* Verso funcional com tarja e dados reais do ciclo */}
          <div
            className="absolute inset-0 backface-hidden rotate-y-180 overflow-hidden rounded-2xl ring-1 ring-white/25"
            style={{
              background: `linear-gradient(155deg, ${card.color} 0%, #111827 92%)`,
              boxShadow: `0 12px 24px -10px ${card.color}aa, inset 0 1px 0 rgba(255,255,255,0.25)`,
            }}
          >
            {/* Tarja magnética */}
            <div className="mt-[8cqw] h-[16cqw] w-full bg-black/75 border-y border-white/10" />

            <div className="p-[6cqw] space-y-[3cqw]">
              <div className="flex items-center justify-between gap-2 rounded-lg bg-white/12 px-[4cqw] py-[2.5cqw] backdrop-blur-xs">
                <span
                  className="text-white/75 uppercase tracking-wider font-medium"
                  style={{ fontSize: 'clamp(6px, 5.5cqw, 10px)' }}
                >
                  Limite
                </span>
                <span
                  className="font-semibold text-white tabular-nums"
                  style={{ fontSize: 'clamp(8px, 7.5cqw, 14px)' }}
                >
                  {card.limitCents && card.limitCents > 0 ? formatBRL(card.limitCents) : 'Sem teto'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-[2.5cqw]">
                <div className="rounded-lg bg-white/10 px-[3.5cqw] py-[2cqw]">
                  <span
                    className="block text-white/70 uppercase tracking-wider"
                    style={{ fontSize: 'clamp(5.5px, 5cqw, 9px)' }}
                  >
                    Fecha dia
                  </span>
                  <span
                    className="font-semibold text-white tabular-nums"
                    style={{ fontSize: 'clamp(8px, 7cqw, 13px)' }}
                  >
                    {card.closingDay ? `Dia ${card.closingDay}` : '—'}
                  </span>
                </div>
                <div className="rounded-lg bg-white/10 px-[3.5cqw] py-[2cqw]">
                  <span
                    className="block text-white/70 uppercase tracking-wider"
                    style={{ fontSize: 'clamp(5.5px, 5cqw, 9px)' }}
                  >
                    Vence dia
                  </span>
                  <span
                    className="font-semibold text-white tabular-nums"
                    style={{ fontSize: 'clamp(8px, 7cqw, 13px)' }}
                  >
                    {card.dueDay ? `Dia ${card.dueDay}` : '—'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </button>
    </div>
  )
}

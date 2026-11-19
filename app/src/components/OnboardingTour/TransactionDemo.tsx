import { Check, Plus, ShoppingCart, Car, Home as HomeIcon, TrendingUp } from 'lucide-react'
import { formatBRL } from '../../utils/finance'

/**
 * Cena que ensina o lançamento de uma despesa.
 * Toda a animação é função de `progress` (0 → 1), sem estado interno:
 * assim a mesma cena roda ao vivo no tour e pode ser capturada quadro a quadro para o vídeo.
 */
const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v))
const phase = (p: number, start: number, end: number) => clamp((p - start) / (end - start))
const typed = (full: string, t: number) => full.slice(0, Math.round(full.length * t))
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3)

const BASE_TOTAL = 124050
const NEW_AMOUNT = 18990

const CAPTIONS = [
  'Toque em "Nova despesa"',
  'Preencha a descrição',
  'Digite o valor',
  'Escolha a categoria',
  'Escolha de onde saiu o dinheiro',
  'Confirme e salve',
  'A despesa entra no histórico e no saldo',
]

function captionFor(p: number) {
  if (p < 0.1) return CAPTIONS[0]
  if (p < 0.32) return CAPTIONS[1]
  if (p < 0.42) return CAPTIONS[2]
  if (p < 0.5) return CAPTIONS[3]
  if (p < 0.58) return CAPTIONS[4]
  if (p < 0.74) return CAPTIONS[5]
  return CAPTIONS[6]
}

export interface TransactionDemoProps {
  /** 0 → início, 1 → despesa salva e somada ao total */
  progress: number
}

export function TransactionDemo({ progress }: TransactionDemoProps) {
  // 1. gatilho do botão de nova despesa
  const opening = easeOut(phase(progress, 0.04, 0.14))
  const pressNew = phase(progress, 0.06, 0.1)
  // 2. preenchimento
  const desc = typed('Mercado do mês', phase(progress, 0.2, 0.32))
  const value = typed('189,90', phase(progress, 0.32, 0.42))
  const categoryPick = easeOut(phase(progress, 0.42, 0.5))
  const bankPick = easeOut(phase(progress, 0.5, 0.58))
  // 3. salvar
  const pressSave = phase(progress, 0.58, 0.63)
  const saved = phase(progress, 0.63, 0.68) > 0.5
  // 4. fecha o formulário e a linha entra na lista
  const closing = easeOut(phase(progress, 0.68, 0.76))
  const rowEnter = easeOut(phase(progress, 0.7, 0.82))
  // 5. total atualiza
  const totalEnter = easeOut(phase(progress, 0.78, 0.97))
  const total = BASE_TOTAL + NEW_AMOUNT * totalEnter

  const formOpacity = opening * (1 - closing)

  return (
    <div className="flex flex-col gap-3 w-full">
      <div className="grid md:grid-cols-2 gap-3 items-start">
        {/* Formulário */}
        <div
          className="rounded-xl border border-border bg-surface p-4 shadow-sm"
          style={{
            opacity: 0.25 + formOpacity * 0.75,
            transform: `translateY(${(1 - opening) * 10}px) scale(${0.97 + opening * 0.03})`,
          }}
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-text-secondary">Nova despesa</span>
            <span
              className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold"
              style={{
                backgroundColor: `color-mix(in srgb, var(--color-accent) ${Math.round(pressNew * 18)}%, transparent)`,
                color: pressNew > 0.3 ? 'var(--color-accent)' : 'var(--color-text-tertiary)',
                transform: `scale(${1 - pressNew * 0.12})`,
              }}
            >
              <Plus size={12} /> Adicionar
            </span>
          </div>

          <label className="block text-[11px] text-text-tertiary mb-1">Descrição</label>
          <div className="w-full px-3 py-2 rounded-xl bg-surface-muted border border-border text-sm mb-2 min-h-[36px]">
            {desc || <span className="text-text-tertiary">Ex.: Mercado</span>}
            {desc.length > 0 && desc.length < 14 && (
              <span className="inline-block w-[1px] h-[14px] align-middle bg-accent ml-[1px]" />
            )}
          </div>

          <label className="block text-[11px] text-text-tertiary mb-1">Valor</label>
          <div className="w-full px-3 py-2 rounded-xl bg-surface-muted border border-border text-sm mb-3 min-h-[36px] font-mono">
            {value ? `R$ ${value}` : <span className="text-text-tertiary">R$ 0,00</span>}
          </div>

          <label className="block text-[11px] text-text-tertiary mb-1">Categoria</label>
          <div className="flex flex-wrap gap-1.5 mb-3">
            {[
              { label: 'Mercado', icon: ShoppingCart },
              { label: 'Transporte', icon: Car },
              { label: 'Casa', icon: HomeIcon },
            ].map((c, i) => {
              const active = i === 0 && categoryPick > 0.5
              return (
                <span
                  key={c.label}
                  className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] transition-colors"
                  style={{
                    borderColor: active ? 'var(--color-accent)' : 'var(--color-border)',
                    backgroundColor: active ? 'var(--color-accent)' : 'var(--color-surface-muted)',
                    color: active ? '#fff' : 'var(--color-text-secondary)',
                    transform: `scale(${active ? 1.03 : 1})`,
                  }}
                >
                  <c.icon size={11} /> {c.label}
                </span>
              )
            })}
          </div>

          <label className="block text-[11px] text-text-tertiary mb-1">Banco / cartão</label>
          <div className="flex flex-wrap gap-1.5 mb-3">
            {['Nubank', 'Inter', 'Dinheiro'].map((b, i) => {
              const active = i === 0 && bankPick > 0.5
              return (
                <span
                  key={b}
                  className="rounded-lg border px-2 py-1 text-[11px]"
                  style={{
                    borderColor: active ? 'var(--color-accent)' : 'var(--color-border)',
                    backgroundColor: active ? 'var(--color-accent)' : 'var(--color-surface-muted)',
                    color: active ? '#fff' : 'var(--color-text-secondary)',
                  }}
                >
                  {b}
                </span>
              )
            })}
          </div>

          <div
            className="flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold text-white"
            style={{
              backgroundColor: saved ? 'var(--color-success)' : 'var(--color-accent)',
              transform: `scale(${1 - pressSave * 0.06})`,
            }}
          >
            {saved ? (
              <>
                <Check size={13} /> Salvo
              </>
            ) : (
              'Salvar despesa'
            )}
          </div>
        </div>

        {/* Histórico */}
        <div className="rounded-xl border border-border bg-surface p-4 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-text-secondary">Últimos lançamentos</span>
            <span className="flex items-center gap-1 text-xs font-semibold text-success">
              <TrendingUp size={12} /> {formatBRL(total)}
            </span>
          </div>

          <div className="space-y-1.5">
            {[
              { name: 'Combustível', value: 21040, bank: 'Nubank' },
              { name: 'Aluguel', value: 103010, bank: 'Inter' },
            ].map((row) => (
              <div
                key={row.name}
                className="flex items-center justify-between rounded-lg bg-surface-muted px-2.5 py-2"
              >
                <span className="flex items-center gap-2 text-xs">
                  <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                  {row.name}
                </span>
                <span className="font-mono text-xs text-text-secondary">{formatBRL(row.value)}</span>
              </div>
            ))}

            <div
              className="flex items-center justify-between rounded-lg px-2.5 py-2 overflow-hidden"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--color-success) 12%, transparent)',
                opacity: rowEnter,
                transform: `translateY(${(1 - rowEnter) * 14}px)`,
                maxHeight: rowEnter * 48,
              }}
            >
              <span className="flex items-center gap-2 text-xs font-semibold">
                <span className="h-1.5 w-1.5 rounded-full bg-success" />
                Mercado do mês
              </span>
              <span className="font-mono text-xs font-semibold text-success">
                {formatBRL(NEW_AMOUNT)}
              </span>
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-border pt-2">
            <span className="text-[11px] text-text-tertiary">Total do mês</span>
            <span className="font-mono text-sm font-semibold">{formatBRL(total)}</span>
          </div>
        </div>
      </div>

      <p className="text-center text-xs text-text-secondary">{captionFor(progress)}</p>
    </div>
  )
}

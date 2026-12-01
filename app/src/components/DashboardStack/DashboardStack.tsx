import { useState } from 'react'
import type { ReactNode } from 'react'
import { ArrowDown, ArrowUp, GripVertical, Maximize2 } from 'lucide-react'
import { DASHBOARD_BLOCK_LABELS } from '../../utils/finance'
import type { DashboardBlockId } from '../../utils/finance'

/** Elementos que respondem por conta própria dentro de um bloco */
const INTERACTIVE = 'input, textarea, select, button, a, label, [role="button"], [contenteditable="true"]'

/** Blocos naturalmente horizontais/densos ocupam as duas colunas do Bento Grid */
const WIDE_BLOCKS = new Set<DashboardBlockId>(['insights', 'projections', 'budget', 'transactions'])

interface DashboardStackProps {
  order: string[]
  onReorder: (order: string[]) => void
  onBlockClick?: (id: string) => void
  blocks: Partial<Record<DashboardBlockId, ReactNode>>
}

/**
 * Organiza os blocos da Visão Geral em Bento Grid responsivo (2 colunas no desktop).
 * Blocos estreitos adjacentes pareiam em 2 colunas com altura uniforme; qualquer bloco
 * que ficaria sozinho em uma linha expande automaticamente para 2 colunas sem deixar buracos.
 */
export function DashboardStack({ order, onReorder, onBlockClick, blocks }: DashboardStackProps) {
  const [dragging, setDragging] = useState<string | null>(null)
  const [overId, setOverId] = useState<string | null>(null)

  const known = Object.keys(blocks) as DashboardBlockId[]
  // Remove ids repetidos da ordem salva: sem isso o mesmo bloco renderiza duas vezes.
  const inOrder = [...new Set(order)].filter((id): id is DashboardBlockId =>
    known.includes(id as DashboardBlockId)
  )
  const visible = [...inOrder, ...known.filter((id) => !inOrder.includes(id))]

  // Calcula dinamicamente quais blocos ocupam largura total (2 cols) para evitar espaços vazios:
  // um bloco compacto solitário entre blocos largos (ou último ímpar da sequência) preenche a linha toda.
  const fullSpanSet = new Set<DashboardBlockId>()
  let halfRun: DashboardBlockId[] = []
  const flushHalfRun = () => {
    if (halfRun.length % 2 === 1) {
      fullSpanSet.add(halfRun[halfRun.length - 1])
    }
    halfRun = []
  }
  for (const id of visible) {
    if (WIDE_BLOCKS.has(id)) {
      flushHalfRun()
      fullSpanSet.add(id)
    } else {
      halfRun.push(id)
    }
  }
  flushHalfRun()

  function moveBlock(id: DashboardBlockId, delta: -1 | 1) {
    const index = visible.indexOf(id)
    const nextIndex = index + delta
    if (index === -1 || nextIndex < 0 || nextIndex >= visible.length) return
    const next = [...visible]
    next.splice(index, 1)
    next.splice(nextIndex, 0, id)
    onReorder(next)
  }

  function handleDrop(e: React.DragEvent, targetId: DashboardBlockId) {
    const sourceId = (e.dataTransfer.getData('text/plain') || dragging) as DashboardBlockId | null
    if (!sourceId || sourceId === targetId) {
      setDragging(null)
      setOverId(null)
      return
    }
    const next = [...visible]
    const from = next.indexOf(sourceId)
    const to = next.indexOf(targetId)
    if (from === -1 || to === -1) {
      setDragging(null)
      setOverId(null)
      return
    }
    next.splice(from, 1)
    next.splice(to, 0, sourceId)
    onReorder(next)
    setDragging(null)
    setOverId(null)
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
      {visible.map((id, index) => {
        const isWide = fullSpanSet.has(id)
        const label = DASHBOARD_BLOCK_LABELS[id]

        return (
          <div
            key={id}
            draggable
            onDragStart={(e) => {
              setDragging(id)
              e.dataTransfer.effectAllowed = 'move'
              e.dataTransfer.setData('text/plain', id)
            }}
            onDragEnd={() => {
              setDragging(null)
              setOverId(null)
            }}
            onDragOver={(e) => {
              e.preventDefault()
              if (overId !== id) setOverId(id)
            }}
            onDragLeave={() => setOverId((current) => (current === id ? null : current))}
            onDrop={(e) => {
              e.preventDefault()
              handleDrop(e, id)
            }}
            className={`group/block relative flex flex-col rounded-2xl transition-all duration-200 ${
              isWide ? 'lg:col-span-2' : ''
            } ${
              dragging === id
                ? 'opacity-40 scale-[0.98] shadow-inner'
                : dragging
                  ? 'opacity-80'
                  : 'opacity-100'
            } ${
              overId === id && dragging && dragging !== id
                ? 'ring-2 ring-accent bg-accent/5'
                : 'ring-0'
            }`}
          >
            {/* Controles do bloco: flutuam na borda superior no hover do desktop sem cobrir conteúdo */}
            <div className="flex items-center justify-end gap-1 mb-1.5 px-1 lg:mb-0 lg:px-1 lg:absolute lg:right-4 lg:-top-3 lg:z-10 lg:rounded-full lg:border lg:border-border lg:bg-surface lg:py-0.5 lg:shadow-sm lg:opacity-0 lg:group-hover/block:opacity-100 lg:focus-within:opacity-100 transition-opacity duration-150">
              <span
                aria-hidden="true"
                title="Arrastar para reordenar"
                className="hidden lg:inline-flex items-center justify-center p-1 text-text-tertiary cursor-grab active:cursor-grabbing"
              >
                <GripVertical size={13} />
              </span>
              <button
                type="button"
                disabled={index === 0}
                onClick={() => moveBlock(id, -1)}
                aria-label={`Mover ${label} para cima`}
                title="Mover para cima"
                className="p-1 rounded-full text-text-tertiary hover:bg-surface-hover hover:text-text-primary disabled:opacity-30 disabled:pointer-events-none transition-colors"
              >
                <ArrowUp size={13} />
              </button>
              <button
                type="button"
                disabled={index === visible.length - 1}
                onClick={() => moveBlock(id, 1)}
                aria-label={`Mover ${label} para baixo`}
                title="Mover para baixo"
                className="p-1 rounded-full text-text-tertiary hover:bg-surface-hover hover:text-text-primary disabled:opacity-30 disabled:pointer-events-none transition-colors"
              >
                <ArrowDown size={13} />
              </button>
              {onBlockClick && (
                <button
                  type="button"
                  onClick={() => onBlockClick(id)}
                  aria-label={`Expandir ${label}`}
                  title={`Expandir ${label}`}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium text-text-secondary hover:bg-accent/10 hover:text-accent transition-colors"
                >
                  <Maximize2 size={11} />
                  <span>Expandir</span>
                </button>
              )}
            </div>

            <div
              onClick={(e) => {
                if (!onBlockClick) return
                // Clique em controle interno (input, botão de meta, categoria) age no
                // próprio bloco; só a área livre do card abre a visão detalhada.
                if ((e.target as HTMLElement).closest(INTERACTIVE)) return
                onBlockClick(id)
              }}
              className={`flex-1 rounded-2xl transition-all duration-300 ${
                onBlockClick && dragging !== id
                  ? 'cursor-pointer hover:shadow-md'
                  : ''
              }`}
            >
              {blocks[id]}
            </div>
          </div>
        )
      })}
    </div>
  )
}
// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { CreditCardList, type CardSummaryItem } from './CreditCardList'

const cards: CardSummaryItem[] = [
  { id: 'nubank', name: 'Nubank', color: '#8A05BE', totalSpent: 15000, fixedCount: 0, transactionCount: 2 },
  { id: 'inter', name: 'Inter', color: '#ff7a00', totalSpent: 8000, fixedCount: 1, transactionCount: 1 },
]

afterEach(() => {
  cleanup()
})

describe('CreditCardList — clique abre direto e botão Selecionar no topo', () => {
  it('abre o cartão diretamente ao clicar e só seleciona após clicar em Selecionar', () => {
    const onOpenCard = vi.fn()
    const onToggle = vi.fn()
    const onShowAll = vi.fn()

    render(
      <CreditCardList
        cards={cards}
        selectedCardIds={[]}
        onToggle={onToggle}
        onOpenCard={onOpenCard}
        onCompare={() => {}}
        onShowAll={onShowAll}
      />
    )

    // Clique direto no cartão abre o painel sem precisar selecionar antes
    fireEvent.click(screen.getByRole('button', { name: /Cartão Nubank/i }))
    expect(onOpenCard).toHaveBeenCalledWith('nubank')
    expect(onToggle).not.toHaveBeenCalled()

    // Clicar em Selecionar ativa o modo seleção
    fireEvent.click(screen.getByRole('button', { name: 'Selecionar' }))
    fireEvent.click(screen.getByRole('button', { name: /Cartão Inter/i }))
    expect(onToggle).toHaveBeenCalledWith('inter')

    // Cancelar sai do modo seleção e limpa
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(onShowAll).toHaveBeenCalled()
  })
})

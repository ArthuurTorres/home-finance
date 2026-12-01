import { Check } from 'lucide-react'
import { CardArt } from '../CardArt/CardArt'

interface CreditCardProps {
  id: string
  name: string
  color: string
  isSelected: boolean
  onSelect: (id: string) => void
}

export function CreditCard({
  id,
  name,
  color,
  isSelected,
  onSelect,
}: CreditCardProps) {
  return (
    <button
      type="button"
      onClick={() => onSelect(id)}
      aria-label={`Selecionar cartão ${name}`}
      aria-pressed={isSelected}
      className={`group relative w-[108px] shrink-0 cursor-pointer rounded-2xl text-left transition-all duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 ${
        isSelected
          ? '-translate-y-0.5 ring-2 ring-accent ring-offset-2 ring-offset-surface shadow-md'
          : 'opacity-90 hover:opacity-100 hover:-translate-y-0.5'
      }`}
    >
      <CardArt card={{ id, name, color }} />

      {/* Selo de confirmação quando selecionado */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute -top-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full border-2 transition-all duration-200 ${
          isSelected
            ? 'scale-100 border-surface bg-accent text-white opacity-100 shadow-sm'
            : 'scale-75 border-surface bg-white/90 text-transparent opacity-0 group-hover:scale-90 group-hover:opacity-100'
        }`}
      >
        <Check size={10} strokeWidth={3.5} />
      </span>
    </button>
  )
}
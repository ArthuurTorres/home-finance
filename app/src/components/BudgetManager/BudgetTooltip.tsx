import type { ReactNode } from 'react'

/** Tooltip flutuante (gasto vs limite), aparece no hover/focus do % */
export function BudgetTooltip({ children }: { children: ReactNode }) {
  return (
    <span
      role="tooltip"
      className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 z-20
        whitespace-nowrap rounded-lg bg-text-primary text-surface text-[10px] font-medium px-2.5 py-1.5
        shadow-lg opacity-0 translate-y-1
        group-hover:opacity-100 group-hover:translate-y-0 group-focus-within:opacity-100 group-focus-within:translate-y-0
        transition-all duration-200"
    >
      {children}
      <span className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-text-primary" aria-hidden="true" />
    </span>
  )
}
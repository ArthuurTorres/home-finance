/**
 * Design tokens centralizados do home-finance.
 *
 * Fonte única de verdade para cores, espaçamentos, raios, sombras, transições,
 * tamanhos de fonte, z-index e animações usados pelos componentes.
 *
 * Os valores de cor são compatíveis com as classes Tailwind definidas em
 * `src/index.css` (theme @theme): surface, surface-muted, surface-hover,
 * border, border-strong, text-primary, text-secondary, text-tertiary,
 * accent, accent-hover, success, warning, danger.
 *
 * Uso: import { COLORS, SPACING, ... } from '@/lib/theme'
 * Hoje os componentes seguem usando classes Tailwind diretamente; estes tokens
 * servem de referência para migração gradual sem quebrar nada existente.
 */

/** Paleta de cores (hex) — espelha os tokens CSS de index.css */
export const COLORS = {
  /** Cor de destaque principal (terracotta) — botões primários, links ativos */
  accent: '#d4603a',
  /** Hover do destaque */
  accentHover: '#b84a28',
  /** Superfície base (fundo de cards/modais) */
  surface: '#ffffff',
  /** Superfície hover (linhas de tabela, itens de lista) */
  surfaceHover: '#f3f4f6',
  /** Superfície muted (fundos secundários, headers) */
  surfaceMuted: '#f9fafb',
  /** Borda padrão */
  border: '#e5e7eb',
  /** Texto principal */
  textPrimary: '#111827',
  /** Texto secundário (labels, descrições) */
  textSecondary: '#6b7280',
  /** Texto terciário (placeholders, hints) */
  textTertiary: '#9ca3af',
  /** Sucesso (receitas, confirmações) */
  success: '#059669',
  /** Aviso (alertas, limites) */
  warning: '#d97706',
  /** Erro (exclusões, falhas) */
  error: '#dc2626',
  /** Informação (dicas, onboarding) */
  info: '#2563eb',
} as const

/** Escala de espaçamento em rem */
export const SPACING = {
  xs: '0.25rem', // 4px
  sm: '0.5rem', // 8px
  md: '1rem', // 16px
  lg: '1.5rem', // 24px
  xl: '2rem', // 32px
} as const

/** Raios de borda */
export const BORDER_RADIUS = {
  sm: '0.25rem', // 4px — badges, chips
  md: '0.5rem', // 8px — inputs, botões
  lg: '0.75rem', // 12px — cards
  xl: '1rem', // 16px — modais
  full: '9999px', // pills, avatares
} as const

/** Sombras */
export const SHADOWS = {
  sm: '0 1px 2px 0 rgba(0, 0, 0, 0.05)',
  md: '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -2px rgba(0, 0, 0, 0.1)',
  lg: '0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -4px rgba(0, 0, 0, 0.1)',
} as const

/** Durações de transição com easing */
export const TRANSITIONS = {
  fast: '150ms cubic-bezier(0.4, 0, 0.2, 1)',
  normal: '300ms cubic-bezier(0.4, 0, 0.2, 1)',
  slow: '500ms cubic-bezier(0.4, 0, 0.2, 1)',
} as const

/** Tamanhos de fonte */
export const FONT_SIZES = {
  xs: '0.75rem', // 12px
  sm: '0.875rem', // 14px
  base: '1rem', // 16px
  lg: '1.125rem', // 18px
  xl: '1.25rem', // 20px
} as const

/** Camadas de empilhamento (z-index) */
export const Z_INDEX = {
  dropdown: 10,
  modal: 50,
  tooltip: 60,
  toast: 100,
} as const

/** Keyframes CSS como strings — para injeção dinâmica ou referência */
export const ANIMATIONS = {
  flip300: `@keyframes flip300 {
  from { opacity: 0; transform: perspective(600px) rotateY(90deg) translateX(12px); }
  to { opacity: 1; transform: perspective(600px) rotateY(0deg) translateX(0); }
}`,
  slideIn: `@keyframes slideIn {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: translateY(0); }
}`,
} as const
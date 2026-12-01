import { supabase } from './supabase'

const STORAGE_KEY = 'hf_pending_invite'
const LEGACY_SESSION_KEY = 'pendingJoinCode'
const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000
const GENERIC_HOUSE_NAMES = new Set(['minha casa', 'casa', 'home finance'])

export function hasCustomHouseName(rawName?: string | null): boolean {
  const trimmed = rawName?.trim()
  if (!trimmed) return false
  return !GENERIC_HOUSE_NAMES.has(trimmed.toLowerCase())
}

/**
 * Resolve o nome exibido da residência:
 * - Se tiver apelido próprio (diferente de "Minha casa" / vazio), usa o apelido;
 * - Caso contrário, usa "Casa do <nome do dono>" (ou "Minha casa" se não houver nome).
 */
export function resolveHouseholdDisplayName(
  rawName?: string | null,
  ownerName?: string | null
): string {
  if (hasCustomHouseName(rawName)) return rawName!.trim()
  const cleanOwner = ownerName?.trim()
  if (cleanOwner) return `Casa do ${cleanOwner}`
  return rawName?.trim() || 'Minha casa'
}

export interface PendingInvite {
  code: string
  houseName?: string
  savedAt: number
}

export interface InvitePreview {
  id: string
  name: string
  memberCount: number
}

function normalizeCode(raw: string): string {
  return raw.trim().toUpperCase()
}

function normalizeHouseName(raw: string | null): string | undefined {
  if (!raw) return undefined
  const trimmed = raw.trim()
  return trimmed ? trimmed.slice(0, 80) : undefined
}

function saveInvite(invite: PendingInvite): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(invite))
    sessionStorage.removeItem(LEGACY_SESSION_KEY)
  } catch {
    // Storage indisponível (ex.: aba privada restrita): ignora sem quebrar a UI
  }
}

/**
 * Lê ?join=CODE (e opcionalmente ?house=NOME) da URL atual, salva no storage
 * e remove os parâmetros da barra de endereços para não reaplicar em refresh.
 */
export function captureInviteFromUrl(): PendingInvite | null {
  if (typeof window === 'undefined') return null

  const params = new URLSearchParams(window.location.search)
  const rawCode = params.get('join')
  if (!rawCode || !rawCode.trim()) return null

  const invite: PendingInvite = {
    code: normalizeCode(rawCode),
    houseName: normalizeHouseName(params.get('house')),
    savedAt: Date.now(),
  }
  saveInvite(invite)

  const url = new URL(window.location.href)
  url.searchParams.delete('join')
  url.searchParams.delete('house')
  window.history.replaceState({}, '', url.pathname + url.search + url.hash)

  return invite
}

/**
 * Devolve o convite pendente atual (capturando antes da URL se acabou de chegar).
 * Também migra a chave legada `pendingJoinCode` do sessionStorage, se houver.
 */
export function getPendingInvite(): PendingInvite | null {
  if (typeof window === 'undefined') return null

  const fromUrl = captureInviteFromUrl()
  if (fromUrl) return fromUrl

  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PendingInvite>
      if (parsed.code && typeof parsed.code === 'string') {
        const age = typeof parsed.savedAt === 'number' ? Date.now() - parsed.savedAt : 0
        if (age <= INVITE_TTL_MS) {
          return {
            code: normalizeCode(parsed.code),
            houseName: normalizeHouseName(parsed.houseName ?? null),
            savedAt: parsed.savedAt ?? Date.now(),
          }
        }
        localStorage.removeItem(STORAGE_KEY)
      }
    }

    const legacy = sessionStorage.getItem(LEGACY_SESSION_KEY)
    if (legacy && legacy.trim()) {
      const migrated: PendingInvite = {
        code: normalizeCode(legacy),
        savedAt: Date.now(),
      }
      saveInvite(migrated)
      return migrated
    }
  } catch {
    return null
  }

  return null
}

/** Atualiza o nome da residência no convite salvo quando obtido pelo backend. */
export function setPendingInviteHouseName(houseName: string): void {
  if (typeof window === 'undefined') return
  const clean = normalizeHouseName(houseName)
  if (!clean) return
  const current = getPendingInvite()
  if (!current) return
  saveInvite({ ...current, houseName: clean })
}

export function clearPendingInvite(): void {
  if (typeof window === 'undefined') return
  try {
    localStorage.removeItem(STORAGE_KEY)
    sessionStorage.removeItem(LEGACY_SESSION_KEY)
  } catch {
    // ignora
  }
}

/** Monta o link de convite incluindo o nome da residência para recepção imediata. */
export function buildInviteLink(code: string, houseName?: string, origin?: string): string {
  const base = origin ?? (typeof window !== 'undefined' ? window.location.origin : '')
  const params = new URLSearchParams({ join: normalizeCode(code) })
  const cleanName = normalizeHouseName(houseName ?? null)
  if (cleanName) params.set('house', cleanName)
  return `${base}/?${params.toString()}`
}

/**
 * Consulta segura de prévia do convite (nome e total de integrantes) antes do login.
 * Retorna null se a RPC ainda não estiver publicada no Supabase ou o código não existir.
 */
export async function fetchInvitePreview(code: string): Promise<InvitePreview | null> {
  const normalized = normalizeCode(code)
  if (!normalized) return null

  try {
    const { data, error } = await supabase.rpc('preview_household_invite', {
      p_code: normalized,
    })
    if (error || !data) return null

    const row = Array.isArray(data) ? data[0] : data
    if (!row || typeof row.name !== 'string') return null

    return {
      id: row.id,
      name: row.name,
      memberCount: typeof row.member_count === 'number' ? row.member_count : 1,
    }
  } catch {
    return null
  }
}

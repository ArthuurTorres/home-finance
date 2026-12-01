import { useExpenseStore } from '../store/useExpenseStore'
import type { Scope } from '../utils/finance'
import { supabase } from './supabase'
import {
  applySnapshot,
  bootstrapSync,
  fetchSnapshot,
  pushSnapshot,
  snapshotOf,
  type Snapshot,
} from './sync'

/**
 * Liga a store ao banco: importa/exporta na primeira conexão, grava em segundo
 * plano cada mudança local (debounce) e assina mudanças em tempo real de outros
 * integrantes da casa via Supabase Realtime.
 */

const DEBOUNCE_MS = 800
const REALTIME_DEBOUNCE_MS = 350
const REALTIME_ECHO_COOLDOWN_MS = 2000
const MAX_RETRIES = 3
const REALTIME_TABLES = ['expenses', 'banks', 'cards', 'members', 'goals', 'budgets', 'categories'] as const

let stopCurrent: (() => void) | null = null

export function stopSync(): void {
  stopCurrent?.()
  stopCurrent = null
}

export function startSync(
  userId: string,
  householdId: string,
  scope: Scope,
  onStatus?: (message: string) => void
): () => void {
  stopSync()

  let disposed = false
  let timer: ReturnType<typeof setTimeout> | null = null
  let realtimeTimer: ReturnType<typeof setTimeout> | null = null
  let inFlight = false
  let dirty = false
  let last = ''
  let lastPushAt = 0
  let retries = 0
  let unsubscribe: (() => void) | null = null
  let channel: ReturnType<typeof supabase.channel> | null = null

  const current = (): Snapshot => snapshotOf(useExpenseStore.getState(), householdId, scope)

  const flush = async () => {
    if (disposed) return
    if (inFlight) {
      dirty = true
      return
    }
    const snapshot = current()
    const serialized = JSON.stringify(snapshot)
    if (serialized === last) return

    inFlight = true
    dirty = false
    try {
      await pushSnapshot(snapshot, userId)
      last = serialized
      lastPushAt = Date.now()
      retries = 0
    } catch (error) {
      retries += 1
      const message = (error as Error).message
      onStatus?.(`Não foi possível salvar na nuvem: ${message}`)
      if (retries <= MAX_RETRIES && !disposed) {
        if (timer) clearTimeout(timer)
        timer = setTimeout(() => {
          timer = null
          void flush()
        }, DEBOUNCE_MS * retries)
      }
    } finally {
      inFlight = false
      if (dirty && !disposed) void flush()
    }
  }

  const schedule = () => {
    if (disposed) return
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => {
      timer = null
      void flush()
    }, DEBOUNCE_MS)
  }

  const refreshFromRemote = async () => {
    if (disposed || inFlight || dirty) return
    try {
      const remote = await fetchSnapshot(userId, householdId, scope)
      if (disposed || inFlight || dirty) return
      applySnapshot(remote, true)
      last = JSON.stringify(current())
    } catch {
      // Falha pontual no refresh em tempo real: próxima alteração tenta novamente
    }
  }

  const scheduleRemoteRefresh = () => {
    if (disposed || inFlight || Date.now() - lastPushAt < REALTIME_ECHO_COOLDOWN_MS) return
    if (realtimeTimer) clearTimeout(realtimeTimer)
    realtimeTimer = setTimeout(() => {
      realtimeTimer = null
      void refreshFromRemote()
    }, REALTIME_DEBOUNCE_MS)
  }

  const startRealtime = () => {
    if (typeof (supabase as { channel?: unknown }).channel !== 'function') return
    const ch = supabase.channel(`hf-sync-${householdId}-${scope}`)
    for (const table of REALTIME_TABLES) {
      ch.on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table,
          filter: `household_id=eq.${householdId}`,
        },
        scheduleRemoteRefresh
      )
    }
    channel = ch.subscribe()
  }

  const bootstrap = async () => {
    try {
      await bootstrapSync(userId, householdId, scope)
    } catch (error) {
      const message = (error as Error).message
      onStatus?.(`Sincronização indisponível: ${message}`)
    } finally {
      if (!disposed) {
        last = JSON.stringify(current())
        // Só ativa a subscription DEPOIS do bootstrap, para que o estado
        // já populado não dispare um push com dados "vazios" (reseteados
        // por setActiveScope) antes de o fetch resolver.
        unsubscribe = useExpenseStore.subscribe(schedule)
        startRealtime()
        if (dirty) void flush()
      }
    }
  }

  void bootstrap()

  const stopper = () => {
    disposed = true
    unsubscribe?.()
    if (timer) clearTimeout(timer)
    if (realtimeTimer) clearTimeout(realtimeTimer)
    timer = null
    realtimeTimer = null
    if (channel && typeof (supabase as { removeChannel?: unknown }).removeChannel === 'function') {
      void supabase.removeChannel(channel)
      channel = null
    }
  }
  stopCurrent = stopper
  return stopper
}

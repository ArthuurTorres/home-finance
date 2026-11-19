import { useExpenseStore } from '../store/useExpenseStore'
import type { Scope } from '../utils/finance'
import { bootstrapSync, pushSnapshot, snapshotOf, type Snapshot } from './sync'

/**
 * Liga a store ao banco: importa/exporta na primeira conexão e, a partir daí,
 * grava em segundo plano cada mudança local (debounce curto para agrupar
 * edições seguidas, como digitar num campo).
 */

const DEBOUNCE_MS = 800
const MAX_RETRIES = 3

let stopCurrent: (() => void) | null = null

export function stopSync(): void {
  stopCurrent?.()
  stopCurrent = null
}

export function startSync(userId: string, householdId: string, scope: Scope, onStatus?: (message: string) => void): () => void {
  stopSync()

  let timer: ReturnType<typeof setTimeout> | null = null
  let inFlight = false
  let dirty = false
  let last = ''
  let retries = 0
  let unsubscribe: (() => void) | null = null

  const current = (): Snapshot => snapshotOf(useExpenseStore.getState(), householdId, scope)

  const flush = async () => {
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
      retries = 0
    } catch (error) {
      retries += 1
      const message = (error as Error).message
      onStatus?.(`Não foi possível salvar na nuvem: ${message}`)
      if (retries <= MAX_RETRIES) {
        if (timer) clearTimeout(timer)
        timer = setTimeout(() => {
          timer = null
          void flush()
        }, DEBOUNCE_MS * retries)
      }
    } finally {
      inFlight = false
      if (dirty) void flush()
    }
  }

  const schedule = () => {
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => {
      timer = null
      void flush()
    }, DEBOUNCE_MS)
  }

  const bootstrap = async () => {
    try {
      await bootstrapSync(userId, householdId, scope)
    } catch (error) {
      const message = (error as Error).message
      onStatus?.(`Sincronização indisponível: ${message}`)
    } finally {
      last = JSON.stringify(current())
      // Só ativa a subscription DEPOIS do bootstrap, para que o estado
      // já populado não dispare um push com dados "vazios" (reseteados
      // por setActiveScope) antes de o fetch resolver.
      unsubscribe = useExpenseStore.subscribe(schedule)
      if (dirty) void flush()
    }
  }

  void bootstrap()

  const stopper = () => {
    unsubscribe?.()
    if (timer) clearTimeout(timer)
    timer = null
  }
  stopCurrent = stopper
  return stopper
}

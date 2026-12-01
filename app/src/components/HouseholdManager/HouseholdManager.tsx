import { useEffect, useState } from 'react'
import { Home, Copy, Check, LogOut, UserPlus, Crown, Trash2, ArrowRightLeft, Link as LinkIcon } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import { ManagerShell } from '../ManagerShell/ManagerShell'
import {
  createHousehold,
  fetchHouseholdMembers,
  fetchMyHousehold,
  joinHousehold,
  leaveHousehold,
  removeHouseholdMember,
  renameHousehold,
  transferOwnership,
  type Household,
  type HouseholdMemberInfo,
} from '../../lib/household'
import {
  buildInviteLink,
  clearPendingInvite,
  getPendingInvite,
  hasCustomHouseName,
  resolveHouseholdDisplayName,
  type PendingInvite,
} from '../../lib/invite'

interface HouseholdManagerProps {
  isOpen: boolean
  /**
   * Fecha o modal. Sem argumento: só fechou.
   * `string`: passou a usar essa casa. `null`: saiu e está sem casa.
   */
  onClose: (nextHouseholdId?: string | null) => void
  onHouseRenamed?: (nextDisplayName: string) => void
}

const accent = '#C0714E'

export function HouseholdManager({ isOpen, onClose, onHouseRenamed }: HouseholdManagerProps) {
  const { user } = useAuth()
  const [household, setHousehold] = useState<Household | null>(null)
  const [members, setMembers] = useState<HouseholdMemberInfo[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [linkCopied, setLinkCopied] = useState(false)
  const [createName, setCreateName] = useState('')
  const [nameDraft, setNameDraft] = useState('')
  const [joinCode, setJoinCode] = useState('')
  const [pendingInvite, setPendingInvite] = useState<PendingInvite | null>(null)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const found = await fetchMyHousehold()
      setHousehold(found)
      setNameDraft(found?.name ?? '')
      setMembers(found ? await fetchHouseholdMembers(found.id) : [])
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!isOpen) return
    void load()
    const pending = getPendingInvite()
    setPendingInvite(pending)
    if (pending && !joinCode) {
      setJoinCode(pending.code)
    }
  }, [isOpen])

  const run = async (action: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const isOwner = household?.owner_id === user?.id
  const userNameFallback =
    (user?.user_metadata?.display_name as string | undefined)?.trim() ||
    user?.email?.split('@')[0] ||
    null
  const ownerName =
    members.find((m) => m.role === 'owner')?.display_name ??
    household?.owner_name ??
    (isOwner || !household ? userNameFallback : null)
  const displayHouseName = resolveHouseholdDisplayName(household?.name, ownerName)

  const copyCode = async () => {
    if (!household) return
    try {
      await navigator.clipboard.writeText(household.invite_code)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      setError('Não foi possível copiar. Anote o código manualmente.')
    }
  }

  return (
    <ManagerShell
      isOpen={isOpen}
      onClose={() => onClose()}
      title="Casa compartilhada"
      subtitle="Quem entra com o código vê e edita as mesmas finanças"
      accent={accent}
      icon={<Home size={18} />}
    >
      {loading ? (
        <p className="text-xs text-text-tertiary">Carregando…</p>
      ) : (
        <div className="space-y-5">
          {error && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/8 px-3 py-2 text-xs text-red-600">
              {error}
            </div>
          )}

          {!household ? (
            <div className="space-y-4">
              {pendingInvite ? (
                <div className="rounded-xl border border-accent/30 bg-accent/8 px-3.5 py-3 space-y-1">
                  <p className="text-xs font-semibold text-accent">
                    Convite para {pendingInvite.houseName ? `"${pendingInvite.houseName}"` : 'residência compartilhada'}
                  </p>
                  <p className="text-xs text-text-secondary leading-relaxed">
                    O código já foi preenchido abaixo. Clique em <strong>Entrar</strong> para fazer parte desta residência.
                  </p>
                </div>
              ) : (
                <p className="text-xs text-text-tertiary leading-relaxed">
                  Você ainda não tem uma casa. Crie a sua ou entre com um código de convite.
                </p>
              )}
              <div className="rounded-xl border border-border p-3 space-y-2">
                <label
                  htmlFor="create-house-nickname"
                  className="text-xs font-medium text-text-primary flex items-center gap-1.5"
                >
                  <Home size={13} /> Apelido da casa (opcional)
                </label>
                <input
                  id="create-house-nickname"
                  value={createName}
                  onChange={(event) => setCreateName(event.target.value)}
                  placeholder={`Ex: ${resolveHouseholdDisplayName(null, ownerName)}, Apê 402...`}
                  maxLength={60}
                  className="w-full px-2.5 py-2 rounded-lg border border-border bg-surface text-sm focus:outline-none focus:border-accent"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      const nextName =
                        createName.trim() || resolveHouseholdDisplayName(null, ownerName)
                      const id = await createHousehold(nextName)
                      setCreateName('')
                      onHouseRenamed?.(nextName)
                      await load()
                      onClose(id)
                    })
                  }
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-accent text-white text-xs font-semibold hover:bg-accent/90 disabled:opacity-60 transition-colors"
                >
                  <Home size={14} /> Criar minha casa
                </button>
              </div>

              <div className="rounded-xl border border-border p-3 space-y-2">
                <label className="text-xs font-medium text-text-primary flex items-center gap-1.5">
                  <UserPlus size={13} /> Entrar com código
                </label>
                <div className="flex gap-2">
                  <input
                    value={joinCode}
                    onChange={(event) => setJoinCode(event.target.value.toUpperCase())}
                    placeholder="EX: 4F7K2A"
                    maxLength={8}
                    className="flex-1 min-w-0 px-2.5 py-2 rounded-lg border border-border bg-surface text-sm tracking-widest uppercase focus:outline-none focus:border-accent"
                  />
                  <button
                    type="button"
                    disabled={busy || joinCode.trim().length < 4}
                    onClick={() =>
                      void run(async () => {
                        const id = await joinHousehold(joinCode.trim())
                        clearPendingInvite()
                        setPendingInvite(null)
                        setJoinCode('')
                        await load()
                        onClose(id)
                      })
                    }
                    className="px-3 py-2 rounded-lg border border-accent/30 text-accent text-xs font-semibold hover:bg-accent/8 disabled:opacity-50 transition-colors"
                  >
                    Entrar
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className="rounded-xl border border-border p-3 space-y-2">
                <label
                  htmlFor="house-nickname-input"
                  className="text-[11px] font-medium text-text-tertiary uppercase tracking-wide"
                >
                  Apelido da casa
                </label>
                <div className="flex gap-2">
                  <input
                    id="house-nickname-input"
                    value={nameDraft}
                    disabled={!isOwner}
                    onChange={(event) => setNameDraft(event.target.value)}
                    placeholder={`Ex: ${resolveHouseholdDisplayName(null, ownerName)}`}
                    maxLength={60}
                    className="flex-1 min-w-0 px-2.5 py-2 rounded-lg border border-border bg-surface text-sm focus:outline-none focus:border-accent disabled:opacity-60"
                  />
                  {isOwner && (
                    <button
                      type="button"
                      disabled={busy || !nameDraft.trim() || nameDraft === household.name}
                      onClick={() =>
                        void run(async () => {
                          const trimmed = nameDraft.trim()
                          await renameHousehold(trimmed)
                          onHouseRenamed?.(resolveHouseholdDisplayName(trimmed, ownerName))
                          await load()
                        })
                      }
                      className="px-3 py-2 rounded-lg border border-accent/30 text-accent text-xs font-semibold hover:bg-accent/8 disabled:opacity-50 transition-colors"
                    >
                      Salvar
                    </button>
                  )}
                </div>
                {!hasCustomHouseName(household.name) && (
                  <p className="text-[11px] text-text-tertiary leading-relaxed">
                    Sem apelido personalizado — quem for convidado verá como{' '}
                    <strong>{displayHouseName}</strong>.
                  </p>
                )}
                {!isOwner && (
                  <p className="text-[11px] text-text-tertiary">
                    Apenas o dono da casa pode alterar o apelido.
                  </p>
                )}
              </div>

              <div className="rounded-xl border border-border p-3 space-y-2">
                <label className="text-[11px] font-medium text-text-tertiary uppercase tracking-wide">
                  Código de convite
                </label>
                <div className="flex items-center gap-2">
                  <code className="flex-1 px-2.5 py-2 rounded-lg bg-surface-muted font-mono text-sm tracking-[0.2em] text-text-primary">
                    {household.invite_code}
                  </code>
                  <button
                    type="button"
                    onClick={() => void copyCode()}
                    title="Copiar código"
                    aria-label="Copiar código"
                    className="w-9 h-9 rounded-lg border border-border flex items-center justify-center text-text-tertiary hover:text-accent hover:border-accent/30 transition-colors"
                  >
                    {copied ? <Check size={14} /> : <Copy size={14} />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const inviteLink = buildInviteLink(
                        household.invite_code,
                        displayHouseName,
                        window.location.origin
                      )
                      void navigator.clipboard.writeText(inviteLink)
                      setLinkCopied(true)
                      setTimeout(() => setLinkCopied(false), 2000)
                    }}
                    title="Copiar link de convite"
                    aria-label="Copiar link de convite"
                    className="w-9 h-9 rounded-lg border border-border flex items-center justify-center text-text-tertiary hover:text-accent hover:border-accent/30 transition-colors"
                  >
                    {linkCopied ? <Check size={14} className="text-green-600" /> : <LinkIcon size={14} />}
                  </button>
                </div>
                <p className="text-[11px] text-text-tertiary leading-relaxed">
                  Quem abrir o link será recepcionado com o convite de <strong>{displayHouseName}</strong> e entrará direto ao acessar ou criar a conta.
                </p>
              </div>

              <div className="rounded-xl border border-border overflow-hidden">
                <div className="px-3 py-2 border-b border-border bg-surface-hover/40">
                  <span className="text-xs font-semibold text-text-primary">
                    Pessoas na casa ({members.length})
                  </span>
                </div>
                <ul className="divide-y divide-border">
                  {members.map((member) => (
                    <li key={member.user_id} className="px-3 py-2.5 flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-full bg-accent/10 text-accent flex items-center justify-center text-xs font-semibold">
                        {(member.display_name ?? member.user_id).slice(0, 2).toUpperCase()}
                      </div>
                      <span className="flex-1 min-w-0 truncate text-sm text-text-primary">
                        {member.display_name ?? 'Sem nome'}
                      </span>
                      {member.role === 'owner' && (
                        <span
                          className="flex items-center gap-1 text-xs font-medium text-accent"
                          title="Dono da casa"
                        >
                          <Crown size={12} /> Dono
                        </span>
                      )}
                      {isOwner && member.user_id !== user?.id && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void run(async () => {
                                await transferOwnership(member.user_id)
                                await load()
                              })
                            }
                            title="Passar a posse da casa para esta pessoa"
                            aria-label="Passar a posse da casa"
                            className="w-7 h-7 rounded-lg border border-border flex items-center justify-center text-text-tertiary hover:text-accent hover:border-accent/30 disabled:opacity-50 transition-colors"
                          >
                            <ArrowRightLeft size={13} />
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void run(async () => {
                                await removeHouseholdMember(member.user_id)
                                await load()
                              })
                            }
                            title="Remover esta pessoa da casa"
                            aria-label="Remover pessoa"
                            className="w-7 h-7 rounded-lg border border-border flex items-center justify-center text-text-tertiary hover:text-red-600 hover:border-red-500/30 disabled:opacity-50 transition-colors"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    await leaveHousehold()
                    await load()
                    onClose(null)
                  })
                }
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg border border-red-500/30 text-red-600 text-xs font-semibold hover:bg-red-500/8 disabled:opacity-60 transition-colors"
              >
                <LogOut size={14} /> Sair desta casa
              </button>
            </>
          )}
        </div>
      )}
    </ManagerShell>
  )
}
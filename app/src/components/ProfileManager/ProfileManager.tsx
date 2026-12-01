import { useState, useEffect } from 'react'
import { UserCog, Check, Mail, Lock, Palette, Sparkles } from 'lucide-react'
import { MEMBER_COLORS, MEMBER_AVATARS, MALE_AVATARS, FEMALE_AVATARS } from '../../utils/finance'
import type { MemberAvatar } from '../../utils/finance'
import { AvatarIcon } from '../AvatarIcon/AvatarIcon'
import { ManagerShell } from '../ManagerShell/ManagerShell'
import { useAuth } from '../../contexts/AuthContext'
import { getMyProfile, updateMyProfile, updateDisplayName, changeEmail, changePassword } from '../../lib/profile'
import { syncMyMemberProfile } from '../../lib/onboarding'
import { supabase } from '../../lib/supabase'

const AVATAR_LABELS: Record<(typeof MEMBER_AVATARS)[number], string> = {
  'male-1': 'Homem, cabelo curto',
  'male-2': 'Homem, barba',
  'male-3': 'Homem, boné',
  'male-4': 'Homem, cacheado',
  'male-5': 'Homem, óculos',
  'female-1': 'Mulher, cabelo longo',
  'female-2': 'Mulher, coque',
  'female-3': 'Mulher, cacheada',
  'female-4': 'Mulher, chanel',
  'female-5': 'Mulher, grisalha',
}

const AVATAR_GROUPS = [
  { label: 'Homens', avatars: MALE_AVATARS },
  { label: 'Mulheres', avatars: FEMALE_AVATARS },
] as const

const inputClass =
  'w-full px-3.5 py-2.5 rounded-xl bg-surface-muted border border-border text-text-primary text-sm placeholder:text-text-tertiary focus:outline-none focus:border-accent/50 focus:ring-2 focus:ring-accent/15 transition-all'

const labelClass = 'block text-[11px] font-medium text-text-secondary mb-1.5 uppercase tracking-wider'

interface ProfileManagerProps {
  isOpen: boolean
  onClose: () => void
  /** abre o tour de boas-vindas em modo prévia */
  onReplayTour?: () => void
}

type Feedback = { kind: 'ok' | 'erro'; text: string } | null

export function ProfileManager({ isOpen, onClose, onReplayTour }: ProfileManagerProps) {
  const { user } = useAuth()

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [avatar, setAvatar] = useState<MemberAvatar>(null)
  const [color, setColor] = useState<string>(MEMBER_COLORS[0])

  const [email, setEmail] = useState('')
  const [emailFeedback, setEmailFeedback] = useState<Feedback>(null)
  const [password, setPassword] = useState('')
  const [passwordFeedback, setPasswordFeedback] = useState<Feedback>(null)

  useEffect(() => {
    if (!isOpen) return
    let active = true
    setLoading(true)
    setError(null)
    setSaved(false)
    setEmail('')
    setPassword('')
    setEmailFeedback(null)
    setPasswordFeedback(null)

    getMyProfile()
      .then((profile) => {
        if (!active) return
        setName(profile?.display_name ?? user?.email?.split('@')[0] ?? '')
        setPhone(profile?.phone ?? '')
        setAvatar((profile?.avatar as MemberAvatar) ?? null)
        setColor(profile?.color ?? MEMBER_COLORS[0])
      })
      .catch((e: unknown) => {
        if (!active) return
        setError(e instanceof Error ? e.message : 'Não foi possível carregar seu perfil.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [isOpen, user?.email])

  const handleSave = async () => {
    const cleanName = name.trim()
    setSaving(true)
    setError(null)
    try {
      await updateMyProfile({ phone: phone.trim() || null, avatar, color })
      if (cleanName) {
        await updateDisplayName(cleanName)
        await supabase.auth.updateUser({ data: { display_name: cleanName } }).catch(() => {})
      }
      await syncMyMemberProfile(undefined, {
        ...(cleanName ? { name: cleanName } : {}),
        color,
        avatar,
      })
      setSaved(true)
      window.setTimeout(() => setSaved(false), 2000)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível salvar.')
    } finally {
      setSaving(false)
    }
  }

  const handleEmail = async () => {
    const value = email.trim()
    if (!value) return
    try {
      await changeEmail(value)
      setEmailFeedback({ kind: 'ok', text: 'Confirmação enviada para o novo e-mail.' })
      setEmail('')
    } catch (e) {
      setEmailFeedback({ kind: 'erro', text: e instanceof Error ? e.message : 'Falha ao alterar e-mail.' })
    }
  }

  const handlePassword = async () => {
    if (password.length < 6) {
      setPasswordFeedback({ kind: 'erro', text: 'A senha precisa ter ao menos 6 caracteres.' })
      return
    }
    try {
      await changePassword(password)
      setPasswordFeedback({ kind: 'ok', text: 'Senha alterada.' })
      setPassword('')
    } catch (e) {
      setPasswordFeedback({ kind: 'erro', text: e instanceof Error ? e.message : 'Falha ao alterar senha.' })
    }
  }

  return (
    <ManagerShell
      isOpen={isOpen}
      onClose={onClose}
      title="Meu perfil"
      subtitle="Seus dados, acesso e aparência"
      accent="#0ea5e9"
      icon={<UserCog size={20} />}
      footer={
        <button
          onClick={handleSave}
          disabled={saving || loading}
          className="w-full py-2.5 px-4 rounded-xl bg-accent text-white font-semibold hover:bg-accent-hover active:scale-[0.98] transition-all shadow-lg shadow-accent/25 text-sm flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {saved ? <Check size={16} /> : null}
          {saving ? 'Salvando...' : saved ? 'Salvo' : 'Salvar alterações'}
        </button>
      }
    >
      {loading ? (
        <p className="py-12 text-center text-sm text-text-tertiary">Carregando perfil...</p>
      ) : (
        <div className="space-y-6">
          {error && (
            <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">{error}</p>
          )}

          {/* Dados pessoais */}
          <section className="space-y-3">
            <div>
              <label className={labelClass} htmlFor="profile-name">
                Nome
              </label>
              <input
                id="profile-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Como você quer ser chamado"
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass} htmlFor="profile-phone">
                Telefone
              </label>
              <input
                id="profile-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="(11) 99999-9999"
                inputMode="tel"
                className={inputClass}
              />
            </div>
          </section>

          {/* Aparência */}
          <section>
            <p className="flex items-center gap-1.5 text-xs font-semibold text-text-primary mb-2">
              <Palette size={14} className="text-text-tertiary" />
              Aparência
            </p>

            <div className="mb-3">
              <label className={labelClass}>Cor</label>
              <div className="flex flex-wrap gap-2">
                {MEMBER_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    className={`w-8 h-8 rounded-full transition-all duration-200 ${
                      color === c
                        ? 'ring-2 ring-offset-2 ring-offset-surface ring-text-primary scale-110'
                        : 'hover:scale-105 opacity-70 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: c }}
                    aria-label={`Selecionar cor ${c}`}
                  />
                ))}
              </div>
            </div>

            <label className={labelClass}>Avatar</label>
            {AVATAR_GROUPS.map((group) => (
              <div key={group.label} className="mb-3">
                <p className="text-[11px] text-text-tertiary font-medium mb-1.5 uppercase tracking-wide">
                  {group.label}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {group.avatars.map((av) => (
                    <button
                      key={av}
                      type="button"
                      onClick={() => setAvatar(av)}
                      title={AVATAR_LABELS[av]}
                      aria-label={AVATAR_LABELS[av]}
                      aria-pressed={avatar === av}
                      className={`rounded-xl p-1 transition-all duration-200 ${
                        avatar === av
                          ? 'ring-2 ring-offset-1 ring-offset-surface ring-accent bg-accent/10'
                          : 'hover:bg-surface-hover'
                      }`}
                    >
                      <AvatarIcon type={av} className="w-9 h-9" />
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </section>

          {/* Acesso */}
          <section className="space-y-3 pt-1 border-t border-border">
            <p className="text-xs font-semibold text-text-primary pt-3">Acesso</p>

            <div>
              <label className={labelClass} htmlFor="profile-email">
                <span className="inline-flex items-center gap-1.5">
                  <Mail size={12} />
                  E-mail atual: {user?.email ?? '—'}
                </span>
              </label>
              <div className="flex gap-2">
                <input
                  id="profile-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Novo e-mail"
                  className={inputClass}
                />
                <button
                  type="button"
                  onClick={handleEmail}
                  disabled={!email.trim()}
                  className="shrink-0 px-3.5 rounded-xl border border-border text-xs font-medium text-text-secondary hover:bg-surface-muted transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Alterar
                </button>
              </div>
              {emailFeedback && (
                <p
                  className={`text-[11px] mt-1.5 ${
                    emailFeedback.kind === 'ok' ? 'text-emerald-600' : 'text-red-600'
                  }`}
                >
                  {emailFeedback.text}
                </p>
              )}
            </div>

            <div>
              <label className={labelClass} htmlFor="profile-password">
                <span className="inline-flex items-center gap-1.5">
                  <Lock size={12} />
                  Nova senha
                </span>
              </label>
              <div className="flex gap-2">
                <input
                  id="profile-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className={inputClass}
                />
                <button
                  type="button"
                  onClick={handlePassword}
                  disabled={!password}
                  className="shrink-0 px-3.5 rounded-xl border border-border text-xs font-medium text-text-secondary hover:bg-surface-muted transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Alterar
                </button>
              </div>
              {passwordFeedback && (
                <p
                  className={`text-[11px] mt-1.5 ${
                    passwordFeedback.kind === 'ok' ? 'text-emerald-600' : 'text-red-600'
                  }`}
                >
                  {passwordFeedback.text}
                </p>
              )}
            </div>
          </section>

          {/* Ajuda */}
          {onReplayTour && (
            <section className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface-muted px-3 py-2.5">
              <div>
                <p className="text-xs font-semibold text-text-primary">Como funciona o app</p>
                <p className="text-[11px] text-text-secondary leading-snug">
                  Reveja o tour: registrar despesas, Casa/Pessoal e as abas.
                </p>
              </div>
              <button
                type="button"
                onClick={onReplayTour}
                className="shrink-0 flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-2 text-xs font-medium text-text-secondary hover:bg-surface-hover transition-all"
              >
                <Sparkles size={14} /> Rever
              </button>
            </section>
          )}
        </div>
      )}
    </ManagerShell>
  )
}
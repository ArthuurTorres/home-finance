import { useState, useRef, useEffect } from 'react';
import { Home, Users } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { supabase } from '../../lib/supabase';
import {
  fetchInvitePreview,
  getPendingInvite,
  setPendingInviteHouseName,
  type PendingInvite,
} from '../../lib/invite';

type Step = 'welcome' | 'email' | 'password' | 'verify' | 'signup' | 'signup-password';

export function LoginScreen() {
  const { signInWithEmail, signUpWithEmail, sendEmailValidation, verifyEmailCode } = useAuth();
  const [step, setStep] = useState<Step>('welcome');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [val, setVal] = useState('');
  const [invite, setInvite] = useState<PendingInvite | null>(() => getPendingInvite());
  const [memberCount, setMemberCount] = useState<number | null>(null);

  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (step !== 'welcome' && !loading) {
      inputRef.current?.focus();
    }
  }, [step, loading]);

  useEffect(() => {
    if (!invite?.code) return;
    let cancelled = false;
    void fetchInvitePreview(invite.code).then((preview) => {
      if (cancelled || !preview) return;
      setPendingInviteHouseName(preview.name);
      setInvite((prev) => (prev ? { ...prev, houseName: preview.name } : prev));
      setMemberCount(preview.memberCount);
    });
    return () => {
      cancelled = true;
    };
  }, [invite?.code]);

  const onChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = e.target.value;
    setVal(v);
    if (step === 'email') setEmail(v);
    else if (step === 'password' || step === 'signup-password') setPassword(v);
    else if (step === 'signup') setDisplayName(v);
  };

  const startEmailValidation = async (targetEmail: string, nameForAccount?: string) => {
    setError(null);
    setInfoMessage(null);
    setLoading(true);
    try {
      const r = await sendEmailValidation(targetEmail, nameForAccount);
      if (r.error) {
        const msg = r.error.message.toLowerCase();
        setError(
          msg.includes('rate limit')
            ? 'Muitos envios seguidos. Aguarde um instante ou entre criando uma senha.'
            : r.error.message
        );
      } else {
        setVal('');
        setStep('verify');
        setInfoMessage(
          `Enviamos uma validação para ${targetEmail}. Clique no link do e-mail ou digite o código recebido — se ainda não tiver cadastro, sua conta será criada automaticamente.`
        );
      }
    } catch {
      setError('Não foi possível enviar a validação. Verifique sua internet.');
    }
    setLoading(false);
  };

  const submitEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);
    setLoading(true);
    try {
      const { data: registered, error: checkErr } = await supabase.rpc('check_email_registered', {
        p_email: email.trim().toLowerCase(),
      });

      if (!checkErr && typeof registered === 'boolean') {
        if (!registered) {
          setLoading(false);
          await startEmailValidation(email);
          return;
        }
        setVal('');
        setStep('password');
        setLoading(false);
        return;
      }

      // Fallback quando a RPC check_email_registered ainda não está publicada:
      // no Supabase moderno "Invalid login credentials" vale tanto para senha errada quanto
      // para e-mail inexistente, então direcionamos para a validação por e-mail (que cria
      // ou entra automaticamente e ainda oferece "Já tenho senha" logo abaixo).
      setLoading(false);
      await startEmailValidation(email);
      return;
    } catch {
      setError('Não foi possível conectar. Verifique sua internet.');
    }
    setVal('');
    setLoading(false);
  };

  const submitPw = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);
    setLoading(true);
    const r = await signInWithEmail(email, password);
    if (r.error) {
      const m = r.error.message.toLowerCase();
      if (m.includes('invalid login') || m.includes('wrong password') || m.includes('bad credentials')) {
        setError(
          'E-mail ou senha incorretos. Se ainda não tem senha ou entrou antes por código, use "Enviar validação" abaixo.'
        );
      } else if (m.includes('email not confirmed')) {
        setError('Confirme seu e-mail antes de entrar ou clique em "Enviar validação" abaixo.');
      } else {
        setError(r.error.message);
      }
    }
    setLoading(false);
  };

  const submitVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const r = await verifyEmailCode(email, val);
    if (r.error) {
      setError('Código inválido ou expirado. Confira o código ou clique no link enviado para o seu e-mail.');
    }
    setLoading(false);
  };

  const submitSignupName = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = displayName.trim();
    if (!trimmed) return;
    setError(null);
    setInfoMessage(null);
    setDisplayName(trimmed);
    setVal(password);
    setStep('signup-password');
  };

  const submitSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);
    setLoading(true);
    const r = await signUpWithEmail(email, password, displayName.trim());
    if (r.error) {
      const m = r.error.message.toLowerCase();
      if (m.includes('already registered') || m.includes('already exists')) {
        setError('Este e-mail já possui conta. Entre com sua senha ou valide pelo e-mail.');
      } else {
        setError(r.error.message);
      }
    } else if (r.needsEmailConfirmation) {
      setInfoMessage(
        `Conta criada! Confirme o link enviado para ${email} e volte aqui para entrar ${
          invite?.houseName ? `em "${invite.houseName}"` : 'na residência'
        }.`
      );
    }
    setLoading(false);
  };

  const houseName = invite?.houseName;
  const houseLabel = houseName ? `"${houseName}"` : 'esta residência';

  const ph: Record<Exclude<Step, 'welcome'>, string> = {
    email: 'seu@email.com ou telefone',
    password: '••••••••',
    verify: 'Código de 6 dígitos do e-mail',
    signup: 'Como podemos te chamar?',
    'signup-password': 'Crie uma senha (mín. 6 caracteres)',
  };
  const ti: Record<Step, string> = invite
    ? {
        welcome: houseName ? `Você foi convidado para ${houseName}` : 'Você foi convidado para uma casa',
        email: houseName ? `Entrar em ${houseName}` : 'Entrar na residência',
        password: 'Que bom te ver de volta',
        verify: 'Valide seu e-mail',
        signup: houseName ? `Entre em ${houseName}` : 'Entre na residência',
        'signup-password': displayName.trim() ? `Olá, ${displayName.trim()}!` : 'Crie sua senha',
      }
    : {
        welcome: 'Bem-vindo à sua casa',
        email: 'Bem-vindo à sua casa',
        password: 'Que bom te ver de volta',
        verify: 'Valide seu e-mail',
        signup: 'Vamos montar sua casa',
        'signup-password': displayName.trim() ? `Olá, ${displayName.trim()}!` : 'Crie sua senha',
      };
  const sub: Record<Step, string> = invite
    ? {
        welcome: 'Você vai fazer parte desta residência para organizar e acompanhar as finanças juntos.',
        email: `Informe seu e-mail para acessar ou criar sua conta em ${houseLabel}`,
        password: `Digite sua senha para entrar em ${houseLabel}`,
        verify: `Ao validar o e-mail, sua conta é criada automaticamente e você já entra em ${houseLabel}`,
        signup: `Primeiro, escolha o nome que vai aparecer em ${houseLabel}`,
        'signup-password': `Agora crie uma senha (mín. 6 caracteres) para entrar em ${houseLabel}`,
      }
    : {
        welcome: 'Sua vida financeira organizada em um só lugar',
        email: 'Digite seu e-mail ou número para começar',
        password: 'Agora, sua senha secreta',
        verify: 'Ao validar seu e-mail, sua conta é criada e conectada automaticamente',
        signup: 'Primeiro, escolha como podemos te chamar',
        'signup-password': 'Agora crie uma senha com pelo menos 6 caracteres',
      };
  const tp = step === 'password' || step === 'signup-password' ? 'password' : 'text';
  const onSubmit =
    step === 'email'
      ? submitEmail
      : step === 'password'
        ? submitPw
        : step === 'verify'
          ? submitVerify
          : step === 'signup'
            ? submitSignupName
            : submitSignup;

  return (
    <div ref={boxRef} className="min-h-screen flex items-center justify-center overflow-hidden relative bg-surface-muted">
      {/* CSS-only animation styles */}
      <style>{`
        @keyframes login-scene-enter {
          from { transform: scale(0.85); opacity: 0; }
          to { transform: scale(1); opacity: 1; }
        }
        @keyframes login-car-drive {
          0% { transform: translateX(-175px); opacity: 1; }
          25% { transform: translateX(-25px); opacity: 1; }
          70% { transform: translateX(-25px); opacity: 1; }
          80% { transform: translateX(-25px); opacity: 0; }
          100% { transform: translateX(-175px); opacity: 0; }
        }
        @keyframes login-road-draw {
          0% { stroke-dashoffset: 150; opacity: 1; }
          25% { stroke-dashoffset: 0; opacity: 1; }
          40% { stroke-dashoffset: 0; opacity: 0; }
          100% { stroke-dashoffset: 150; opacity: 0; }
        }
        @keyframes login-family-walk {
          0%, 25% { opacity: 0; transform: translate(-25px, 78px) scale(1); }
          30% { opacity: 1; transform: translate(-25px, 78px) scale(1); }
          50% { opacity: 1; transform: translate(42px, 78px) scale(1); }
          55% { opacity: 1; transform: translate(50px, 78px) scale(0.1); }
          60%, 100% { opacity: 0; transform: translate(50px, 78px) scale(0.1); }
        }
        @keyframes login-door {
          0%, 48% { width: 16px; }
          53% { width: 1px; }
          58% { width: 16px; }
          100% { width: 16px; }
        }
        @keyframes login-light {
          0%, 50% { opacity: 0; }
          54% { opacity: 0.9; }
          58% { opacity: 0; }
          100% { opacity: 0; }
        }
        @keyframes login-smoke-rise {
          0%, 55% { opacity: 0.3; transform: translateY(0); }
          65% { opacity: 0.8; transform: translateY(-12px); }
          75% { opacity: 0.3; transform: translateY(0); }
          100% { opacity: 0.3; transform: translateY(0); }
        }
        @keyframes login-smoke-idle {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-3px); }
        }
        .login-svg { animation: login-scene-enter 0.9s cubic-bezier(0.33, 1, 0.68, 1) both; }
        .login-car { animation: login-car-drive 10s ease-in-out infinite; }
        .login-road { animation: login-road-draw 10s ease-in-out infinite; }
        .login-family { animation: login-family-walk 10s ease-in-out infinite; }
        .login-door { animation: login-door 10s ease-in-out infinite; }
        .login-light { animation: login-light 10s ease-in-out infinite; }
        .login-smoke { animation: login-smoke-rise 10s ease-in-out infinite; }
        .login-smoke-inner { animation: login-smoke-idle 2s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) {
          .login-svg, .login-car, .login-road, .login-family,
          .login-door, .login-light, .login-smoke, .login-smoke-inner {
            animation: none !important;
          }
          .login-car { transform: translateX(-25px); opacity: 1; }
          .login-road { stroke-dashoffset: 0; opacity: 1; }
          .login-family { opacity: 0; }
          .login-smoke { opacity: 0.3; }
        }
      `}</style>

      <div
        className="absolute inset-0 pointer-events-none"
        style={{ background: 'radial-gradient(ellipse at 50% 30%, rgba(212,96,58,0.05) 0%, transparent 70%)' }}
      />
      <div className="relative z-10 flex flex-col items-center max-w-sm w-full px-6">
        {/* SVG narrativo com animação CSS pura (substitui GSAP) */}
        <svg
          viewBox="-110 -5 260 130"
          className="login-svg w-full max-w-[340px] h-auto mb-6 drop-shadow-lg"
          fill="none"
          aria-hidden="true"
        >
          {/* Chão e vegetação */}
          <ellipse cx="50" cy="100" rx="95" ry="12" fill="#d1fae5" />
          <circle cx="8" cy="86" r="9" fill="#34d399" />
          <circle cx="92" cy="86" r="9" fill="#34d399" />

          {/* Casa */}
          <rect x="25" y="52" width="50" height="42" rx="2" fill="#fbbf24" />
          <path d="M18 55L50 26L82 55H18Z" fill="#f97316" stroke="#ea580c" strokeWidth="2" strokeLinejoin="round" />
          <rect x="62" y="33" width="6" height="13" rx="1" fill="#f97316" />

          {/* Fumaça */}
          <g className="login-smoke" opacity="0.3">
            <g className="login-smoke-inner">
              <circle cx="65" cy="27" r="3" fill="#94a3b8" />
              <circle cx="68" cy="19" r="4" fill="#94a3b8" />
              <circle cx="64" cy="11" r="5" fill="#94a3b8" />
            </g>
          </g>

          {/* Janelas */}
          <rect x="30" y="59" width="11" height="11" rx="1" fill="#bae6fd" stroke="#fff" strokeWidth="1.5" />
          <line x1="35.5" y1="59" x2="35.5" y2="70" stroke="#fff" strokeWidth="1.5" />
          <line x1="30" y1="64.5" x2="41" y2="64.5" stroke="#fff" strokeWidth="1.5" />
          <rect x="59" y="59" width="11" height="11" rx="1" fill="#bae6fd" stroke="#fff" strokeWidth="1.5" />
          <line x1="64.5" y1="59" x2="64.5" y2="70" stroke="#fff" strokeWidth="1.5" />
          <line x1="59" y1="64.5" x2="70" y2="64.5" stroke="#fff" strokeWidth="1.5" />

          {/* Fundo escuro da porta (visível quando aberta) */}
          <rect x="42" y="68" width="16" height="26" fill="#1e293b" />
          <rect className="login-light" x="42" y="68" width="16" height="26" fill="#fef3c7" opacity="0" />
          {/* Porta: rect simples que encolhe para a esquerda (simula dobradiça sem transform-origin) */}
          <rect className="login-door" x="42" y="68" width="16" height="26" rx="1" fill="#475569" />

          {/* Estrada */}
          <path
            className="login-road"
            d="M-175 97L-25 97"
            stroke="#d4c4b0"
            strokeWidth="3"
            strokeLinecap="round"
            fill="none"
            strokeDasharray="150"
            strokeDashoffset="150"
          />

          {/* Carro - começa fora da cena à esquerda */}
          <g className="login-car" style={{ transform: 'translateX(-175px)' }}>
            <rect x="-13" y="84" width="26" height="11" rx="3" fill="#c4704b" />
            <rect x="-9" y="78" width="18" height="8" rx="2" fill="#e8a87c" />
            <circle cx="-7" cy="96" r="3.5" fill="#475569" />
            <circle cx="7" cy="96" r="3.5" fill="#475569" />
            <rect x="11" y="87" width="3" height="3" rx="1" fill="#fbbf24" />
          </g>

          {/* Família (oculta até carro chegar) */}
          <g className="login-family" opacity="0">
            <circle cx="0" cy="0" r="3" fill="#475569" />
            <rect x="-2" y="3" width="4" height="10" rx="2" fill="#475569" />
            <circle cx="8" cy="2" r="2.5" fill="#64748b" />
            <rect x="6.5" y="4.5" width="3" height="7" rx="1.5" fill="#64748b" />
            <ellipse cx="16" cy="8" rx="4" ry="2.5" fill="#f59e0b" />
            <circle cx="19" cy="6" r="2" fill="#f59e0b" />
          </g>
        </svg>

        {/* Selo compacto do convite nos passos seguintes */}
        {invite && step !== 'welcome' && (
          <div className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-accent/25 bg-accent/10 px-3 py-1 text-[11px] font-medium text-accent">
            <Home size={12} className="text-accent" />
            <span>
              Convite{houseName ? `: ${houseName}` : ' para residência'} · {invite.code}
            </span>
          </div>
        )}

        {/* Título e subtítulo */}
        <h1 className="text-xl font-bold text-text-primary tracking-tight mb-1 text-center">{ti[step]}</h1>
        <p className="text-xs text-text-secondary mb-6 text-center">{sub[step]}</p>

        {/* Step welcome: cartão de recepção do convite (quando veio por link) + botão */}
        {step === 'welcome' && (
          <>
            {invite && (
              <div className="mb-5 w-full max-w-[320px] rounded-2xl border border-accent/25 bg-surface px-4 py-3.5 text-left shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-accent">
                    <Home size={13} /> Convite para residência
                  </span>
                  <span className="rounded-md bg-surface-muted border border-border px-2 py-0.5 font-mono text-[11px] font-semibold text-text-primary">
                    {invite.code}
                  </span>
                </div>
                {houseName && (
                  <p className="mt-1.5 text-sm font-bold text-text-primary">{houseName}</p>
                )}
                <p className="mt-1 text-xs leading-relaxed text-text-secondary">
                  Ao entrar ou criar sua conta, você já entra direto para esta residência e acompanha as despesas compartilhadas — o seu espaço Pessoal continua privado.
                </p>
                {memberCount !== null && (
                  <p className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-medium text-accent">
                    <Users size={12} />
                    {memberCount === 1 ? '1 integrante na casa' : `${memberCount} integrantes na casa`}
                  </p>
                )}
              </div>
            )}
            <button
              onClick={() => setStep('email')}
              className="w-full max-w-[280px] py-3 rounded-full bg-accent text-white font-medium shadow-md shadow-accent/20 hover:bg-accent-hover active:scale-[0.98] transition-all text-sm"
            >
              {invite ? 'Aceitar convite e continuar' : 'Continuar'}
            </button>
          </>
        )}

        {/* Steps email/password/verify/signup/signup-password: input + botão */}
        {step !== 'welcome' && (
          <form onSubmit={onSubmit} className="w-full max-w-[280px] space-y-3">
            <label htmlFor="loginInput" className="sr-only">
              {step === 'email'
                ? 'E-mail ou telefone'
                : step === 'password'
                  ? 'Senha'
                  : step === 'verify'
                    ? 'Código de validação'
                    : step === 'signup'
                      ? 'Seu nome'
                      : 'Crie uma senha'}
            </label>
            <input
              id="loginInput"
              ref={inputRef}
              type={tp}
              required
              minLength={step === 'signup-password' ? 6 : undefined}
              aria-required="true"
              aria-invalid={!!error}
              value={val}
              onChange={onChange}
              placeholder={ph[step]}
              inputMode={step === 'verify' ? 'numeric' : undefined}
              autoComplete={
                step === 'password'
                  ? 'current-password'
                  : step === 'signup-password'
                    ? 'new-password'
                    : step === 'email'
                      ? 'email'
                      : step === 'verify'
                        ? 'one-time-code'
                        : 'name'
              }
              className={`w-full text-center text-base text-text-primary placeholder:text-text-tertiary bg-transparent border-0 border-b-2 border-border-strong focus:border-accent focus:ring-0 focus:outline-none pb-2 transition-colors ${
                step === 'verify' ? 'tracking-[0.25em] font-mono' : ''
              }`}
              style={{
                background: 'transparent',
                boxShadow: 'none',
                WebkitAppearance: 'none',
                borderRadius: 0,
              }}
            />

            <button
              type="submit"
              disabled={
                loading ||
                !val.trim() ||
                (step === 'signup-password' && password.length < 6)
              }
              className="w-full py-3 rounded-full bg-accent text-white font-medium shadow-md shadow-accent/20 hover:bg-accent-hover active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed transition-all text-sm"
            >
              {loading
                ? 'Carregando...'
                : step === 'email' || step === 'signup'
                  ? 'Continuar'
                  : step === 'password'
                    ? invite
                      ? 'Entrar na residência'
                      : 'Entrar na casa'
                    : step === 'verify'
                      ? 'Validar e entrar'
                      : invite
                        ? 'Criar conta e entrar na casa'
                        : 'Criar minha casa'}
            </button>

            {step === 'email' && (
              <div className="space-y-1.5 pt-1 text-center">
                <button
                  type="button"
                  disabled={loading || !email.trim()}
                  onClick={() => {
                    setStep('signup');
                    setVal('');
                    setDisplayName('');
                    setPassword('');
                    setError(null);
                    setInfoMessage(null);
                  }}
                  className="w-full text-center text-xs font-medium text-accent hover:text-accent-hover disabled:opacity-40 transition-colors"
                >
                  {invite ? 'Criar conta com senha nesta residência' : 'Criar conta com senha'}
                </button>
                <button
                  type="button"
                  disabled={loading || !email.trim()}
                  onClick={() => {
                    setStep('password');
                    setVal('');
                    setPassword('');
                    setError(null);
                    setInfoMessage(null);
                  }}
                  className="w-full text-center text-xs text-text-secondary hover:text-accent disabled:opacity-40 transition-colors"
                >
                  Já tenho senha — entrar com senha
                </button>
              </div>
            )}

            {step === 'password' && (
              <div className="space-y-1.5 pt-1 text-center">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void startEmailValidation(email)}
                  className="w-full text-center text-xs font-medium text-accent hover:text-accent-hover transition-colors"
                >
                  Não tem conta ou prefere validar por e-mail? Enviar validação
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStep('signup');
                    setVal('');
                    setPassword('');
                    setError(null);
                    setInfoMessage(null);
                  }}
                  className="w-full text-center text-xs text-text-secondary hover:text-accent transition-colors"
                >
                  {invite
                    ? 'Ou criar conta com senha nesta residência'
                    : 'Ou criar conta com senha'}
                </button>
              </div>
            )}

            {step === 'verify' && (
              <div className="space-y-1.5 pt-1 text-center">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void startEmailValidation(email)}
                  className="w-full text-center text-xs font-medium text-accent hover:text-accent-hover transition-colors"
                >
                  Reenviar e-mail de validação
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStep('password');
                    setVal('');
                    setPassword('');
                    setError(null);
                    setInfoMessage(null);
                  }}
                  className="w-full text-center text-xs text-text-secondary hover:text-accent transition-colors"
                >
                  Já tenho senha — entrar com minha senha
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStep('signup');
                    setVal('');
                    setPassword('');
                    setError(null);
                    setInfoMessage(null);
                  }}
                  className="w-full text-center text-xs text-text-secondary hover:text-accent transition-colors"
                >
                  Prefiro criar uma senha agora
                </button>
              </div>
            )}
          </form>
        )}

        {infoMessage && (
          <div role="status" className="mt-3 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs w-full max-w-[280px] text-center">
            {infoMessage}
          </div>
        )}

        {error && (
          <div role="alert" className="mt-3 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs w-full max-w-[280px] text-center">
            {error}
          </div>
        )}

        {step !== 'welcome' && (
          <button
            type="button"
            onClick={() => {
              if (step === 'signup-password') {
                setStep('signup');
                setVal(displayName);
                setError(null);
                setInfoMessage(null);
                return;
              }
              setStep('welcome');
              setVal('');
              setPassword('');
              setError(null);
              setInfoMessage(null);
            }}
            className="mt-4 text-xs text-text-tertiary hover:text-accent transition-colors"
          >
            ← Voltar
          </button>
        )}

        <p className="mt-8 text-xs text-text-tertiary">Seus dados ficam seguros no Supabase</p>
      </div>
    </div>
  );
}
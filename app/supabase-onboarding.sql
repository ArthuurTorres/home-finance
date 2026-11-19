-- ============================================================
-- ONBOARDING — marca quem já viu o tour de boas-vindas
-- Idempotente: pode rodar quantas vezes quiser.
-- ============================================================

-- 1. Coluna: quando a pessoa terminou (ou pulou) o tour.
--    NULL = usuário novo = o tour deve abrir.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS onboarded_at TIMESTAMPTZ;

-- 2. Contas que já existiam antes deste recurso não são "novas":
--    marca como visto para o tour não aparecer para quem já usa o app.
UPDATE public.profiles p
   SET onboarded_at = now()
 WHERE p.onboarded_at IS NULL
   AND p.created_at < now() - INTERVAL '1 day';

-- 3. RPC: o próprio usuário marca o tour como visto (nunca aceita id de terceiro).
CREATE OR REPLACE FUNCTION public.finish_onboarding()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN;
  END IF;

  -- Garante que a linha existe antes de atualizar (mesma regra de ensure_profile).
  INSERT INTO public.profiles (user_id) VALUES (auth.uid())
  ON CONFLICT (user_id) DO NOTHING;

  UPDATE public.profiles
     SET onboarded_at = COALESCE(onboarded_at, now()),
         updated_at   = now()
   WHERE user_id = auth.uid();
END;
$$;

GRANT EXECUTE ON FUNCTION public.finish_onboarding() TO authenticated;

NOTIFY pgrst, 'reload schema';

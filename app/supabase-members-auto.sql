-- Membros automáticos: o rótulo de "membro" passa a nascer e morrer junto com o vínculo da casa.
--
-- Antes: a linha em `members` só existia se alguém a criava no botão "Adicionar membro".
-- Quem entrava pelo código de convite ficava sem rótulo e não aparecia em "Quem pagou?"
-- nem na Balança por Membro.
--
-- Agora: todo vínculo em `household_members` ganha um rótulo em `members` (nome, cor e
-- avatar vindos do perfil, com fallbacks), e o rótulo é apagado ao sair da casa.

-- ─────────────────────────────────────────────────────────────
-- 1. Um rótulo por pessoa por casa
-- ─────────────────────────────────────────────────────────────
CREATE UNIQUE INDEX IF NOT EXISTS members_household_user_key
  ON public.members (household_id, user_id);

-- ─────────────────────────────────────────────────────────────
-- 2. Criar o rótulo quando a pessoa entra na casa
-- ─────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.ensure_member_label()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  palette  TEXT[] := ARRAY['#f97316', '#0ea5e9', '#8b5cf6', '#ec4899', '#10b981', '#f59e0b', '#6366f1', '#64748b'];
  v_name   TEXT;
  v_color  TEXT;
  v_avatar TEXT;
  v_used   INT;
BEGIN
  -- Já existe rótulo para esta pessoa nesta casa: nada a fazer.
  IF EXISTS (
    SELECT 1 FROM public.members
     WHERE household_id = NEW.household_id AND user_id = NEW.user_id
  ) THEN
    RETURN NEW;
  END IF;

  SELECT p.display_name, p.color, p.avatar
    INTO v_name, v_color, v_avatar
    FROM public.profiles p
   WHERE p.user_id = NEW.user_id;

  -- Sem perfil: usa o e-mail como nome legível.
  IF v_name IS NULL OR btrim(v_name) = '' THEN
    SELECT split_part(u.email, '@', 1) INTO v_name FROM auth.users u WHERE u.id = NEW.user_id;
  END IF;

  -- Cor: a do perfil, ou a próxima livre da paleta (alternando para não repetir em sequência).
  IF v_color IS NULL OR btrim(v_color) = '' THEN
    SELECT count(*) INTO v_used FROM public.members WHERE household_id = NEW.household_id;
    v_color := palette[(v_used % array_length(palette, 1)) + 1];
  END IF;

  INSERT INTO public.members (id, user_id, household_id, name, color, avatar)
  VALUES (gen_random_uuid(), NEW.user_id, NEW.household_id,
          COALESCE(NULLIF(btrim(v_name), ''), 'Membro'), v_color, v_avatar);

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS household_members_ensure_label ON public.household_members;
CREATE TRIGGER household_members_ensure_label
  AFTER INSERT ON public.household_members
  FOR EACH ROW EXECUTE FUNCTION public.ensure_member_label();

-- ─────────────────────────────────────────────────────────────
-- 3. Apagar o rótulo quando a pessoa sai da casa
-- ─────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.drop_member_label()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  DELETE FROM public.members
   WHERE household_id = OLD.household_id AND user_id = OLD.user_id;
  RETURN OLD;
END;
$function$;

DROP TRIGGER IF EXISTS household_members_drop_label ON public.household_members;
CREATE TRIGGER household_members_drop_label
  AFTER DELETE ON public.household_members
  FOR EACH ROW EXECUTE FUNCTION public.drop_member_label();

-- ─────────────────────────────────────────────────────────────
-- 4. Backfill: quem já está na casa sem rótulo ganha um agora
-- ─────────────────────────────────────────────────────────────
DO $backfill$
DECLARE
  palette TEXT[] := ARRAY['#f97316', '#0ea5e9', '#8b5cf6', '#ec4899', '#10b981', '#f59e0b', '#6366f1', '#64748b'];
  r RECORD;
  v_name TEXT;
  v_color TEXT;
  v_avatar TEXT;
  v_used INT;
BEGIN
  FOR r IN
    SELECT hm.user_id, hm.household_id
      FROM public.household_members hm
     WHERE NOT EXISTS (
       SELECT 1 FROM public.members m
        WHERE m.household_id = hm.household_id AND m.user_id = hm.user_id
     )
  LOOP
    SELECT p.display_name, p.color, p.avatar
      INTO v_name, v_color, v_avatar
      FROM public.profiles p
     WHERE p.user_id = r.user_id;

    IF v_name IS NULL OR btrim(v_name) = '' THEN
      SELECT split_part(u.email, '@', 1) INTO v_name FROM auth.users u WHERE u.id = r.user_id;
    END IF;

    IF v_color IS NULL OR btrim(v_color) = '' THEN
      SELECT count(*) INTO v_used FROM public.members WHERE household_id = r.household_id;
      v_color := palette[(v_used % array_length(palette, 1)) + 1];
    END IF;

    INSERT INTO public.members (id, user_id, household_id, name, color, avatar)
    VALUES (gen_random_uuid(), r.user_id, r.household_id,
            COALESCE(NULLIF(btrim(v_name), ''), 'Membro'), v_color, v_avatar);
  END LOOP;
END;
$backfill$;

-- ─────────────────────────────────────────────────────────────
-- 5. A sincronização do app pode ler e escrever o próprio rótulo
--    (a policy members_household_all já cobre ALL por casa)
-- ─────────────────────────────────────────────────────────────
GRANT EXECUTE ON FUNCTION public.ensure_member_label() TO authenticated;
GRANT EXECUTE ON FUNCTION public.drop_member_label() TO authenticated;
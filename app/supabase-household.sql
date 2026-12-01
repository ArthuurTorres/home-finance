-- Home Finance — Casa compartilhada (família)
-- Rode DEPOIS de supabase-schema.sql, uma única vez, no SQL Editor do Supabase.
-- É idempotente: pode ser executado de novo sem duplicar nada.
--
-- O que muda:
--   * os dados deixam de ser de UMA conta e passam a ser de UMA CASA (household);
--   * cada pessoa tem o próprio login e entra na casa por um código de convite;
--   * despesa marcada como "personal" fica visível só para quem a criou (garantido pela RLS);
--   * preferências (ordem do dashboard, membro ativo) continuam por pessoa.

-- 1. Casa, integrantes e perfil ------------------------------------------------
CREATE TABLE IF NOT EXISTS public.households (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL,
  invite_code TEXT NOT NULL UNIQUE,
  owner_id    UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.household_members (
  household_id UUID NOT NULL REFERENCES public.households(id) ON DELETE CASCADE,
  user_id      UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role         TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'member')),
  joined_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (household_id, user_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS household_members_one_house_idx
  ON public.household_members (user_id);

CREATE TABLE IF NOT EXISTS public.profiles (
  user_id      UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT,
  phone        TEXT,
  avatar       TEXT,
  color        TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Código de convite: 6 caracteres sem letras/números ambíguos (O/0, I/1) ----
CREATE OR REPLACE FUNCTION public.gen_invite_code()
RETURNS TEXT AS $$
DECLARE
  alphabet TEXT := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  result   TEXT := '';
BEGIN
  FOR i IN 1..6 LOOP
    result := result || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
  END LOOP;
  RETURN result;
END;
$$ LANGUAGE plpgsql;

-- 3. Coluna de casa nas tabelas de dados --------------------------------------
ALTER TABLE public.expenses   ADD COLUMN IF NOT EXISTS household_id UUID REFERENCES public.households(id) ON DELETE CASCADE;
ALTER TABLE public.banks      ADD COLUMN IF NOT EXISTS household_id UUID REFERENCES public.households(id) ON DELETE CASCADE;
ALTER TABLE public.cards      ADD COLUMN IF NOT EXISTS household_id UUID REFERENCES public.households(id) ON DELETE CASCADE;
ALTER TABLE public.members    ADD COLUMN IF NOT EXISTS household_id UUID REFERENCES public.households(id) ON DELETE CASCADE;
ALTER TABLE public.categories ADD COLUMN IF NOT EXISTS household_id UUID REFERENCES public.households(id) ON DELETE CASCADE;
ALTER TABLE public.budgets    ADD COLUMN IF NOT EXISTS household_id UUID REFERENCES public.households(id) ON DELETE CASCADE;
ALTER TABLE public.goals      ADD COLUMN IF NOT EXISTS household_id UUID REFERENCES public.households(id) ON DELETE CASCADE;

-- 4. Backfill: cada conta que já tem dados ganha a própria casa e vira dona ---
DO $$
DECLARE
  u RECORD;
  h UUID;
BEGIN
  FOR u IN
    SELECT user_id FROM public.expenses
    UNION SELECT user_id FROM public.banks
    UNION SELECT user_id FROM public.cards
    UNION SELECT user_id FROM public.members
    UNION SELECT user_id FROM public.categories
    UNION SELECT user_id FROM public.budgets
    UNION SELECT user_id FROM public.goals
  LOOP
    SELECT household_id INTO h
      FROM public.household_members
     WHERE user_id = u.user_id
     LIMIT 1;

    IF h IS NULL THEN
      INSERT INTO public.households (name, invite_code, owner_id)
      VALUES ('Minha casa', public.gen_invite_code(), u.user_id)
      RETURNING id INTO h;

      INSERT INTO public.household_members (household_id, user_id, role)
      VALUES (h, u.user_id, 'owner')
      ON CONFLICT DO NOTHING;
    END IF;

    UPDATE public.expenses   SET household_id = h WHERE user_id = u.user_id AND household_id IS NULL;
    UPDATE public.banks      SET household_id = h WHERE user_id = u.user_id AND household_id IS NULL;
    UPDATE public.cards      SET household_id = h WHERE user_id = u.user_id AND household_id IS NULL;
    UPDATE public.members    SET household_id = h WHERE user_id = u.user_id AND household_id IS NULL;
    UPDATE public.categories SET household_id = h WHERE user_id = u.user_id AND household_id IS NULL;
    UPDATE public.budgets    SET household_id = h WHERE user_id = u.user_id AND household_id IS NULL;
    UPDATE public.goals      SET household_id = h WHERE user_id = u.user_id AND household_id IS NULL;
  END LOOP;
END $$;

-- 5. Chaves: o dado é da casa, não da conta -----------------------------------
-- Categorias e orçamentos são compartilhados: a identidade é (casa, nome).
ALTER TABLE public.categories DROP CONSTRAINT IF EXISTS categories_pkey;
ALTER TABLE public.categories ADD CONSTRAINT categories_pkey PRIMARY KEY (household_id, name);

ALTER TABLE public.budgets DROP CONSTRAINT IF EXISTS budgets_pkey;
ALTER TABLE public.budgets ADD CONSTRAINT budgets_pkey PRIMARY KEY (household_id, category);

-- Bancos e cartões têm id curto ('nubank', 'cash'): dois integrantes usariam o mesmo.
ALTER TABLE public.banks DROP CONSTRAINT IF EXISTS banks_pkey;
ALTER TABLE public.banks ADD CONSTRAINT banks_pkey PRIMARY KEY (household_id, id);

ALTER TABLE public.cards DROP CONSTRAINT IF EXISTS cards_pkey;
ALTER TABLE public.cards ADD CONSTRAINT cards_pkey PRIMARY KEY (household_id, id);

CREATE INDEX IF NOT EXISTS expenses_household_date_idx  ON public.expenses (household_id, date DESC);
CREATE INDEX IF NOT EXISTS expenses_household_month_idx ON public.expenses (household_id, type);
CREATE INDEX IF NOT EXISTS members_household_idx        ON public.members (household_id);
CREATE INDEX IF NOT EXISTS goals_household_idx          ON public.goals (household_id);

-- 6. Casas do usuário logado --------------------------------------------------
-- SECURITY DEFINER porque é usada dentro das próprias políticas de RLS:
-- sem isso, a consulta em household_members se chamaria de novo infinitamente.
CREATE OR REPLACE FUNCTION public.my_household_ids()
RETURNS SETOF UUID
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT household_id FROM public.household_members WHERE user_id = auth.uid();
$$;

-- 7. RLS ----------------------------------------------------------------------
ALTER TABLE public.households        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.household_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles          ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS households_member_read ON public.households;
CREATE POLICY households_member_read ON public.households
  FOR SELECT TO authenticated
  USING (id IN (SELECT public.my_household_ids()));

DROP POLICY IF EXISTS households_owner_update ON public.households;
CREATE POLICY households_owner_update ON public.households
  FOR UPDATE TO authenticated
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS household_members_read ON public.household_members;
CREATE POLICY household_members_read ON public.household_members
  FOR SELECT TO authenticated
  USING (household_id IN (SELECT public.my_household_ids()));

DROP POLICY IF EXISTS profiles_read ON public.profiles;
CREATE POLICY profiles_read ON public.profiles
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR user_id IN (
      SELECT hm.user_id FROM public.household_members hm
       WHERE hm.household_id IN (SELECT public.my_household_ids())
    )
  );

DROP POLICY IF EXISTS profiles_write ON public.profiles;
CREATE POLICY profiles_write ON public.profiles
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Dados da casa: todos os integrantes leem e escrevem...
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['banks','cards','categories','budgets','goals']
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_owner_all', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_household_all', t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL TO authenticated
         USING (household_id IN (SELECT public.my_household_ids()))
         WITH CHECK (household_id IN (SELECT public.my_household_ids()))',
      t || '_household_all', t
    );
  END LOOP;

  FOREACH t IN ARRAY ARRAY['members']
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_owner_all', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_household_all', t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL TO authenticated
         USING (household_id IN (SELECT public.my_household_ids()))
         WITH CHECK (household_id IN (SELECT public.my_household_ids()))',
      t || '_household_all', t
    );
  END LOOP;
END $$;

-- ...menos despesa "personal", que só quem criou enxerga e altera.
DROP POLICY IF EXISTS expenses_owner_all ON public.expenses;
DROP POLICY IF EXISTS expenses_household_read ON public.expenses;
DROP POLICY IF EXISTS expenses_household_insert ON public.expenses;
DROP POLICY IF EXISTS expenses_household_update ON public.expenses;
DROP POLICY IF EXISTS expenses_household_delete ON public.expenses;

CREATE POLICY expenses_household_read ON public.expenses
  FOR SELECT TO authenticated
  USING (
    household_id IN (SELECT public.my_household_ids())
    AND (privacy IS DISTINCT FROM 'personal' OR user_id = auth.uid())
  );

CREATE POLICY expenses_household_insert ON public.expenses
  FOR INSERT TO authenticated
  WITH CHECK (
    household_id IN (SELECT public.my_household_ids())
    AND user_id = auth.uid()
    AND (privacy IS DISTINCT FROM 'personal' OR user_id = auth.uid())
  );

CREATE POLICY expenses_household_update ON public.expenses
  FOR UPDATE TO authenticated
  USING (
    household_id IN (SELECT public.my_household_ids())
    AND (privacy IS DISTINCT FROM 'personal' OR user_id = auth.uid())
  )
  WITH CHECK (
    household_id IN (SELECT public.my_household_ids())
    AND (privacy IS DISTINCT FROM 'personal' OR user_id = auth.uid())
  );

CREATE POLICY expenses_household_delete ON public.expenses
  FOR DELETE TO authenticated
  USING (
    household_id IN (SELECT public.my_household_ids())
    AND (privacy IS DISTINCT FROM 'personal' OR user_id = auth.uid())
  );

-- 8. Ações atômicas de casa ---------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_household(p_name TEXT DEFAULT 'Minha casa')
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  new_id   UUID;
  new_code TEXT;
  attempt  INT := 0;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Precisa estar logado.';
  END IF;

  IF EXISTS (SELECT 1 FROM public.household_members WHERE user_id = auth.uid()) THEN
    RAISE EXCEPTION 'Você já participa de uma casa.';
  END IF;

  LOOP
    attempt := attempt + 1;
    new_code := public.gen_invite_code();
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.households WHERE invite_code = new_code);
    IF attempt > 20 THEN
      RAISE EXCEPTION 'Não foi possível gerar um código de convite.';
    END IF;
  END LOOP;

  INSERT INTO public.households (name, invite_code, owner_id)
  VALUES (COALESCE(NULLIF(trim(p_name), ''), 'Minha casa'), new_code, auth.uid())
  RETURNING id INTO new_id;

  INSERT INTO public.household_members (household_id, user_id, role)
  VALUES (new_id, auth.uid(), 'owner');

  RETURN new_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.join_household(p_code TEXT)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  target UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Precisa estar logado.';
  END IF;

  IF EXISTS (SELECT 1 FROM public.household_members WHERE user_id = auth.uid()) THEN
    RAISE EXCEPTION 'Você já participa de uma casa. Saia dela antes de entrar em outra.';
  END IF;

  SELECT id INTO target
    FROM public.households
   WHERE invite_code = upper(trim(p_code));

  IF target IS NULL THEN
    RAISE EXCEPTION 'Código de convite inválido.';
  END IF;

  INSERT INTO public.household_members (household_id, user_id, role)
  VALUES (target, auth.uid(), 'member');

  RETURN target;
END;
$$;

CREATE OR REPLACE FUNCTION public.leave_household()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  current_id  UUID;
  is_owner    BOOLEAN;
  other_count INT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Precisa estar logado.';
  END IF;

  SELECT household_id INTO current_id
    FROM public.household_members
   WHERE user_id = auth.uid()
   LIMIT 1;

  IF current_id IS NULL THEN
    RETURN;
  END IF;

  SELECT owner_id = auth.uid() INTO is_owner FROM public.households WHERE id = current_id;
  SELECT count(*) INTO other_count
    FROM public.household_members
   WHERE household_id = current_id AND user_id <> auth.uid();

  IF is_owner AND other_count > 0 THEN
    RAISE EXCEPTION 'Você é o dono da casa. Transfira ou remova os outros integrantes antes de sair.';
  END IF;

  IF other_count = 0 THEN
    -- Última pessoa da casa: leva os dados com ela (ON DELETE CASCADE).
    DELETE FROM public.households WHERE id = current_id AND owner_id = auth.uid();
  END IF;

  DELETE FROM public.household_members
   WHERE household_id = current_id AND user_id = auth.uid();
END;
$$;

CREATE OR REPLACE FUNCTION public.rename_household(p_name TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.households
     SET name = COALESCE(NULLIF(trim(p_name), ''), name)
   WHERE owner_id = auth.uid();
END;
$$;

CREATE OR REPLACE FUNCTION public.regenerate_invite_code()
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  target   UUID;
  new_code TEXT;
  attempt  INT := 0;
BEGIN
  SELECT id INTO target FROM public.households WHERE owner_id = auth.uid() LIMIT 1;
  IF target IS NULL THEN
    RAISE EXCEPTION 'Apenas o dono da casa pode gerar um novo código.';
  END IF;

  LOOP
    attempt := attempt + 1;
    new_code := public.gen_invite_code();
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.households WHERE invite_code = new_code);
    IF attempt > 20 THEN
      RAISE EXCEPTION 'Não foi possível gerar um código de convite.';
    END IF;
  END LOOP;

  UPDATE public.households SET invite_code = new_code WHERE id = target;
  RETURN new_code;
END;
$$;

-- 9. Perfil: nome exibido na lista de integrantes ------------------------------
CREATE OR REPLACE FUNCTION public.ensure_profile(p_display_name TEXT DEFAULT NULL)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN;
  END IF;

  INSERT INTO public.profiles (user_id, display_name)
  VALUES (auth.uid(), NULLIF(trim(p_display_name), ''))
  ON CONFLICT (user_id) DO UPDATE
    SET display_name = COALESCE(NULLIF(trim(p_display_name), ''), public.profiles.display_name);
END;
$$;

-- 10. Permissões --------------------------------------------------------------
GRANT EXECUTE ON FUNCTION public.my_household_ids()        TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_household(TEXT)    TO authenticated;
GRANT EXECUTE ON FUNCTION public.join_household(TEXT)      TO authenticated;
GRANT EXECUTE ON FUNCTION public.leave_household()         TO authenticated;
GRANT EXECUTE ON FUNCTION public.rename_household(TEXT)    TO authenticated;
GRANT EXECUTE ON FUNCTION public.regenerate_invite_code()  TO authenticated;
GRANT EXECUTE ON FUNCTION public.ensure_profile(TEXT)      TO authenticated;

-- Perfil do usuário (editável pelo próprio)
CREATE OR REPLACE FUNCTION public.update_my_profile(
  p_display_name TEXT DEFAULT NULL,
  p_phone        TEXT DEFAULT NULL,
  p_avatar        TEXT DEFAULT NULL,
  p_color         TEXT DEFAULT NULL,
  p_email         TEXT DEFAULT NULL  -- email real: via Auth API, não aqui
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result public.profiles;
BEGIN
  UPDATE public.profiles
  SET  display_name = COALESCE(p_display_name, display_name),
       phone        = COALESCE(p_phone,        phone),
       avatar       = COALESCE(p_avatar,        avatar),
       color        = COALESCE(p_color,         color),
       updated_at   = now()
  WHERE user_id = auth.uid()
  RETURNING * INTO v_result;

  IF p_email IS NOT NULL AND p_email != '' THEN
    BEGIN
      UPDATE auth.users SET email = p_email WHERE id = auth.uid();
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE 'Email update skipped or failed: %', sqlerrm;
    END;
  END IF;

  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_my_profile(TEXT,TEXT,TEXT,TEXT,TEXT) TO authenticated;

-- Troca de senha (recomendado: email do Supabase Auth ou magia, aqui só ponte)
CREATE OR REPLACE FUNCTION public.update_my_password(TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM update_auth_user_password(auth.uid(), $1);
  RETURN TRUE;
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_my_password(TEXT) TO authenticated;

-- Prévia pública mínima de um convite (apelido da casa ou "Casa do <dono>" + integrantes)
-- para recepcionar quem abre o link antes mesmo de fazer login.
CREATE OR REPLACE FUNCTION public.preview_household_invite(p_code TEXT)
RETURNS TABLE (id UUID, name TEXT, member_count INT)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT
    h.id,
    CASE
      WHEN NULLIF(trim(h.name), '') IS NOT NULL
       AND lower(trim(h.name)) NOT IN ('minha casa', 'casa')
        THEN trim(h.name)
      WHEN NULLIF(trim(COALESCE(p.display_name, u.raw_user_meta_data->>'display_name', split_part(u.email, '@', 1))), '') IS NOT NULL
        THEN 'Casa do ' || trim(COALESCE(p.display_name, u.raw_user_meta_data->>'display_name', split_part(u.email, '@', 1)))
      ELSE 'Minha casa'
    END AS name,
    count(hm.user_id)::int AS member_count
  FROM public.households h
  LEFT JOIN public.household_members hm ON hm.household_id = h.id
  LEFT JOIN public.profiles p ON p.user_id = h.owner_id
  LEFT JOIN auth.users u ON u.id = h.owner_id
  WHERE h.invite_code = upper(trim(p_code))
  GROUP BY h.id, h.name, p.display_name, u.raw_user_meta_data, u.email
  LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION public.preview_household_invite(TEXT) TO anon, authenticated;

-- Verifica se um e-mail já possui conta para direcionar novos usuários direto
-- à validação por e-mail (que cria a conta automaticamente ao validar).
CREATE OR REPLACE FUNCTION public.check_email_registered(p_email TEXT)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = auth
AS $$
  SELECT EXISTS (
    SELECT 1
      FROM auth.users
     WHERE lower(email) = lower(trim(p_email))
       AND encrypted_password IS NOT NULL
       AND encrypted_password <> ''
  );
$$;

GRANT EXECUTE ON FUNCTION public.check_email_registered(TEXT) TO anon, authenticated;

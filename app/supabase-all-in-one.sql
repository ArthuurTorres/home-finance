-- ============================================================================
-- Home Finance — Script SQL Consolidado (Idempotente)
-- Ordem completa: schema base + casas/convites + membros + onboarding + escopo
-- + metadados de cartão (limite/fechamento/vencimento) + Supabase Realtime.
-- ============================================================================


-- >>>>>>>>>>>>>>>>>>>> supabase-schema.sql <<<<<<<<<<<<<<<<<<<<

-- Home Finance — Schema de persistência
-- Aplicado no projeto Supabase (vkvakbgtkwfpzntzgpsn).
-- Escopo: um dono por linha (user_id), protegido por RLS. Valores monetários em centavos.

-- 1. Transações ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.expenses (
  id                UUID PRIMARY KEY,
  user_id           UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  description       TEXT NOT NULL,
  date              TIMESTAMPTZ NOT NULL,
  amount_cents      INTEGER NOT NULL CHECK (amount_cents >= 0),
  due_day           INTEGER NOT NULL CHECK (due_day BETWEEN 1 AND 31),
  installments      INTEGER NOT NULL DEFAULT 1 CHECK (installments > 0),
  paid_installments INTEGER NOT NULL DEFAULT 0 CHECK (paid_installments >= 0),
  is_paid           BOOLEAN NOT NULL DEFAULT FALSE,
  is_recurring      BOOLEAN NOT NULL DEFAULT FALSE,
  category          TEXT NOT NULL,
  card_id           TEXT NOT NULL,
  bank_id           TEXT,
  type              TEXT NOT NULL DEFAULT 'expense' CHECK (type IN ('income', 'expense')),
  member_id         UUID,
  essentiality      TEXT CHECK (essentiality IN ('essential', 'necessary', 'extra')),
  tags              TEXT[] NOT NULL DEFAULT '{}',
  privacy           TEXT CHECK (privacy IN ('family', 'personal')),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS expenses_user_date_idx ON public.expenses (user_id, date DESC);
CREATE INDEX IF NOT EXISTS expenses_user_month_idx ON public.expenses (user_id, type);

-- 2. Bancos (onde a receita entra) --------------------------------------------
CREATE TABLE IF NOT EXISTS public.banks (
  user_id    UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  id         TEXT NOT NULL,
  name       TEXT NOT NULL,
  color      TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, id)
);

-- 3. Cartões de crédito -------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.cards (
  user_id    UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  id         TEXT NOT NULL,
  name       TEXT NOT NULL,
  color      TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, id)
);

-- 4. Categorias (nome + ícone) ------------------------------------------------
CREATE TABLE IF NOT EXISTS public.categories (
  user_id    UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  icon       TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, name)
);

-- 5. Membros da casa ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.members (
  id         UUID PRIMARY KEY,
  user_id    UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  color      TEXT NOT NULL,
  avatar     TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 6. Orçamento mensal por categoria ------------------------------------------
CREATE TABLE IF NOT EXISTS public.budgets (
  user_id     UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  category    TEXT NOT NULL,
  limit_cents INTEGER NOT NULL CHECK (limit_cents >= 0),
  PRIMARY KEY (user_id, category)
);

-- 7. Metas de poupança --------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.goals (
  id            UUID PRIMARY KEY,
  user_id       UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  name          TEXT NOT NULL,
  target_cents  INTEGER NOT NULL CHECK (target_cents > 0),
  current_cents INTEGER NOT NULL DEFAULT 0 CHECK (current_cents >= 0),
  deadline      TEXT,
  color         TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 8. Preferências de interface ------------------------------------------------
CREATE TABLE IF NOT EXISTS public.preferences (
  user_id          UUID PRIMARY KEY DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  dashboard_order  TEXT[] NOT NULL DEFAULT '{}',
  active_member_id UUID,
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 9. Row Level Security -------------------------------------------------------
ALTER TABLE public.expenses    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.banks       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cards       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.members     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.budgets     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.goals       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.preferences ENABLE ROW LEVEL SECURITY;

-- Política única por tabela: o dono enxerga e altera apenas as próprias linhas.
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['expenses','banks','cards','categories','members','budgets','goals','preferences']
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_owner_all', t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid())',
      t || '_owner_all', t
    );
  END LOOP;
END $$;

-- 10. updated_at automático ---------------------------------------------------
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS expenses_touch_updated_at ON public.expenses;
CREATE TRIGGER expenses_touch_updated_at
  BEFORE UPDATE ON public.expenses
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS preferences_touch_updated_at ON public.preferences;
CREATE TRIGGER preferences_touch_updated_at
  BEFORE UPDATE ON public.preferences
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();



-- >>>>>>>>>>>>>>>>>>>> supabase-household.sql <<<<<<<<<<<<<<<<<<<<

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



-- >>>>>>>>>>>>>>>>>>>> supabase-members.sql <<<<<<<<<<<<<<<<<<<<

-- ============================================================================
-- Pessoas da casa: remover integrante e transferir a posse
--
-- Antes: public.household_members só tinha política de SELECT, então a tela
-- "Casa" não conseguia remover ninguém (e não havia RPC para isso).
-- Aqui a escrita passa a existir apenas por RPC SECURITY DEFINER, com as
-- regras verificadas no banco — nenhum cliente altera papel ou remove pessoa
-- por acesso direto à tabela.
--
-- Idempotente: pode rodar mais de uma vez.
-- ============================================================================

-- ── 1. Remover alguém da casa (só o dono) ------------------------------------
-- O que for pessoal vai junto com a pessoa (mesma regra do leave_household).
CREATE OR REPLACE FUNCTION public.remove_household_member(p_user_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  current_id UUID;
  am_owner   BOOLEAN;
  solo_id    UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Precisa estar logado.';
  END IF;

  IF p_user_id = auth.uid() THEN
    RAISE EXCEPTION 'Para sair da casa, use a opção Sair.';
  END IF;

  SELECT household_id INTO current_id
    FROM public.household_members
   WHERE user_id = auth.uid()
   LIMIT 1;

  IF current_id IS NULL THEN
    RAISE EXCEPTION 'Você não está em uma casa.';
  END IF;

  SELECT (h.owner_id = auth.uid()) INTO am_owner
    FROM public.households h
   WHERE h.id = current_id;

  IF NOT COALESCE(am_owner, false) THEN
    RAISE EXCEPTION 'Só o dono da casa pode remover integrantes.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.household_members
     WHERE household_id = current_id AND user_id = p_user_id
  ) THEN
    RAISE EXCEPTION 'Essa pessoa não faz parte da casa.';
  END IF;

  -- Espaço próprio da pessoa removida, para levar o que é só dela.
  SELECT household_id INTO solo_id
    FROM public.household_members
   WHERE user_id = p_user_id AND household_id <> current_id
   LIMIT 1;

  IF solo_id IS NULL THEN
    INSERT INTO public.households (name, invite_code, owner_id)
    VALUES ('Meu espaço', public.gen_invite_code(), p_user_id)
    RETURNING id INTO solo_id;

    INSERT INTO public.household_members (household_id, user_id, role)
    VALUES (solo_id, p_user_id, 'owner');
  END IF;

  UPDATE public.expenses   SET household_id = solo_id WHERE owner_id = p_user_id AND scope = 'personal' AND household_id = current_id;
  UPDATE public.banks      SET household_id = solo_id WHERE owner_id = p_user_id AND scope = 'personal' AND household_id = current_id;
  UPDATE public.cards      SET household_id = solo_id WHERE owner_id = p_user_id AND scope = 'personal' AND household_id = current_id;
  UPDATE public.categories SET household_id = solo_id WHERE owner_id = p_user_id AND scope = 'personal' AND household_id = current_id;
  UPDATE public.budgets    SET household_id = solo_id WHERE owner_id = p_user_id AND scope = 'personal' AND household_id = current_id;
  UPDATE public.goals      SET household_id = solo_id WHERE owner_id = p_user_id AND scope = 'personal' AND household_id = current_id;

  DELETE FROM public.household_members
   WHERE household_id = current_id AND user_id = p_user_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.remove_household_member(UUID) TO authenticated;

-- ── 2. Transferir a posse da casa (só o dono) --------------------------------
CREATE OR REPLACE FUNCTION public.transfer_household_ownership(p_user_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  current_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Precisa estar logado.';
  END IF;

  SELECT household_id INTO current_id
    FROM public.household_members
   WHERE user_id = auth.uid()
   LIMIT 1;

  IF current_id IS NULL THEN
    RAISE EXCEPTION 'Você não está em uma casa.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.households
     WHERE id = current_id AND owner_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'Só o dono da casa pode transferir a posse.';
  END IF;

  IF p_user_id = auth.uid() THEN
    RAISE EXCEPTION 'Você já é o dono da casa.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.household_members
     WHERE household_id = current_id AND user_id = p_user_id
  ) THEN
    RAISE EXCEPTION 'Essa pessoa não faz parte da casa.';
  END IF;

  UPDATE public.households SET owner_id = p_user_id WHERE id = current_id;

  UPDATE public.household_members
     SET role = 'member'
   WHERE household_id = current_id AND user_id = auth.uid();

  UPDATE public.household_members
     SET role = 'owner'
   WHERE household_id = current_id AND user_id = p_user_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.transfer_household_ownership(UUID) TO authenticated;

-- ── 3. Recarregar o cache do PostgREST ---------------------------------------
NOTIFY pgrst, 'reload schema';



-- >>>>>>>>>>>>>>>>>>>> supabase-members-auto.sql <<<<<<<<<<<<<<<<<<<<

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

-- ─────────────────────────────────────────────────────────────
-- 6. Manter `public.members` sincronizado ao atualizar `profiles`
-- ─────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.sync_profile_to_member_label()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF NULLIF(btrim(NEW.display_name), '') IS NOT NULL
     OR NEW.color IS DISTINCT FROM OLD.color
     OR NEW.avatar IS DISTINCT FROM OLD.avatar THEN
    UPDATE public.members
       SET name = COALESCE(NULLIF(btrim(NEW.display_name), ''), name),
           color = COALESCE(NULLIF(btrim(NEW.color), ''), color),
           avatar = COALESCE(NEW.avatar, avatar)
     WHERE user_id = NEW.user_id;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS profiles_sync_member_label ON public.profiles;
CREATE TRIGGER profiles_sync_member_label
  AFTER UPDATE OF display_name, color, avatar ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.sync_profile_to_member_label();

GRANT EXECUTE ON FUNCTION public.sync_profile_to_member_label() TO authenticated;

-- Atualiza imediatamente rótulos que ficaram com prefixo do e-mail mesmo após definir display_name
UPDATE public.members m
   SET name = btrim(p.display_name),
       color = COALESCE(NULLIF(btrim(p.color), ''), m.color),
       avatar = COALESCE(p.avatar, m.avatar)
  FROM public.profiles p
  JOIN auth.users u ON u.id = p.user_id
 WHERE m.user_id = p.user_id
   AND NULLIF(btrim(p.display_name), '') IS NOT NULL
   AND (m.name = split_part(u.email, '@', 1) OR btrim(m.name) = '' OR m.name = 'Membro');



-- >>>>>>>>>>>>>>>>>>>> supabase-onboarding.sql <<<<<<<<<<<<<<<<<<<<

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



-- >>>>>>>>>>>>>>>>>>>> supabase-scope.sql <<<<<<<<<<<<<<<<<<<<

-- =============================================================================
-- Casa + Pessoal: cada dado tem DONO e ESCOPO
--
-- Antes: tudo (despesas, bancos, cartões, metas, orçamento) era da casa; a
-- coluna `privacy` existia em expenses, mas nenhum cálculo a respeitava.
--
-- Depois: cada linha guarda
--   scope    = 'house'    -> visível para todos os integrantes da casa
--            | 'personal' -> visível só para o dono (garantido pela RLS)
--   owner_id = quem manda no dado: o dono da casa (house) ou a própria
--              pessoa (personal). Entra na chave única para que "nubank"
--              pessoal e "nubank" da casa possam coexistir.
--
-- `user_id` continua sendo AUTORIA (quem criou), não muda de significado.
--
-- Idempotente: pode rodar de novo sem erro nem perda de dado.
-- =============================================================================

-- 1. Colunas ------------------------------------------------------------------
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['expenses','banks','cards','categories','budgets','goals']
  LOOP
    EXECUTE format(
      'ALTER TABLE public.%I
         ADD COLUMN IF NOT EXISTS scope TEXT NOT NULL DEFAULT ''house''
           CHECK (scope IN (''house'',''personal''))',
      t
    );
    EXECUTE format(
      'ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS owner_id UUID DEFAULT auth.uid()',
      t
    );
  END LOOP;
END $$;

-- 2. Backfill -----------------------------------------------------------------
-- O `privacy` era a única marca de pessoal que já existia em expenses.
UPDATE public.expenses
   SET scope = 'personal'
 WHERE privacy = 'personal'
   AND scope IS DISTINCT FROM 'personal';

-- Dono do dado da casa = dono da casa (não quem digitou). Sem isso, dois
-- integrantes criando "nubank" gerariam duas linhas.
UPDATE public.banks b
   SET owner_id = h.owner_id
  FROM public.households h
 WHERE h.id = b.household_id AND b.scope = 'house'
   AND b.owner_id IS DISTINCT FROM h.owner_id;

UPDATE public.cards c
   SET owner_id = h.owner_id
  FROM public.households h
 WHERE h.id = c.household_id AND c.scope = 'house'
   AND c.owner_id IS DISTINCT FROM h.owner_id;

UPDATE public.categories c
   SET owner_id = h.owner_id
  FROM public.households h
 WHERE h.id = c.household_id AND c.scope = 'house'
   AND c.owner_id IS DISTINCT FROM h.owner_id;

UPDATE public.budgets b
   SET owner_id = h.owner_id
  FROM public.households h
 WHERE h.id = b.household_id AND b.scope = 'house'
   AND b.owner_id IS DISTINCT FROM h.owner_id;

UPDATE public.goals g
   SET owner_id = h.owner_id
  FROM public.households h
 WHERE h.id = g.household_id AND g.scope = 'house'
   AND g.owner_id IS DISTINCT FROM h.owner_id;

UPDATE public.expenses e
   SET owner_id = h.owner_id
  FROM public.households h
 WHERE h.id = e.household_id AND e.scope = 'house'
   AND e.owner_id IS DISTINCT FROM h.owner_id;

-- 3. Invariante: personal sempre do próprio autor; house sempre do dono da casa
-- Feito em gatilho para valer mesmo se o cliente mandar owner_id errado
-- (ou nenhum), em INSERT e em UPDATE.
CREATE OR REPLACE FUNCTION public.normalize_scope_owner()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.scope = 'personal' THEN
    NEW.owner_id := auth.uid();
    NEW.user_id  := auth.uid();
  ELSE
    SELECT h.owner_id INTO NEW.owner_id
      FROM public.households h
     WHERE h.id = NEW.household_id;
    IF NEW.user_id IS NULL THEN
      NEW.user_id := auth.uid();
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['expenses','banks','cards','categories','budgets','goals']
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I', t || '_scope_owner', t);
    EXECUTE format(
      'CREATE TRIGGER %I BEFORE INSERT OR UPDATE ON public.%I
         FOR EACH ROW EXECUTE FUNCTION public.normalize_scope_owner()',
      t || '_scope_owner', t
    );
  END LOOP;
END $$;

-- owner_id passa a ser obrigatório (após o backfill).
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['expenses','banks','cards','categories','budgets','goals']
  LOOP
    EXECUTE format('ALTER TABLE public.%I ALTER COLUMN owner_id SET NOT NULL', t);
  END LOOP;
END $$;

-- 4. Chaves únicas com dono ---------------------------------------------------
-- id curto ('nubank', 'cash', nome da categoria) repete entre casa e pessoal.
-- Ordem dos índices sem PK antiga: apagar duplicatas antes de recriar a chave.
DELETE FROM public.banks b
 WHERE b.ctid NOT IN (
   SELECT DISTINCT ON (c.household_id, c.owner_id, c.id) c.ctid
     FROM public.banks c
    ORDER BY c.household_id, c.owner_id, c.id, c.created_at
 );

DELETE FROM public.cards b
 WHERE b.ctid NOT IN (
   SELECT DISTINCT ON (c.household_id, c.owner_id, c.id) c.ctid
     FROM public.cards c
    ORDER BY c.household_id, c.owner_id, c.id, c.created_at
 );

DELETE FROM public.categories b
 WHERE b.ctid NOT IN (
   SELECT DISTINCT ON (c.household_id, c.owner_id, c.name) c.ctid
     FROM public.categories c
    ORDER BY c.household_id, c.owner_id, c.name, c.created_at
 );

ALTER TABLE public.banks      DROP CONSTRAINT IF EXISTS banks_pkey;
ALTER TABLE public.banks      ADD CONSTRAINT banks_pkey PRIMARY KEY (household_id, owner_id, id);

ALTER TABLE public.cards      DROP CONSTRAINT IF EXISTS cards_pkey;
ALTER TABLE public.cards      ADD CONSTRAINT cards_pkey PRIMARY KEY (household_id, owner_id, id);

ALTER TABLE public.categories DROP CONSTRAINT IF EXISTS categories_pkey;
ALTER TABLE public.categories ADD CONSTRAINT categories_pkey PRIMARY KEY (household_id, owner_id, name);

ALTER TABLE public.budgets    DROP CONSTRAINT IF EXISTS budgets_pkey;
ALTER TABLE public.budgets    ADD CONSTRAINT budgets_pkey PRIMARY KEY (household_id, owner_id, category);

CREATE INDEX IF NOT EXISTS expenses_scope_idx ON public.expenses (household_id, scope, owner_id);
CREATE INDEX IF NOT EXISTS banks_scope_idx    ON public.banks (household_id, scope);
CREATE INDEX IF NOT EXISTS cards_scope_idx    ON public.cards (household_id, scope);
CREATE INDEX IF NOT EXISTS categories_scope_idx ON public.categories (household_id, scope);
CREATE INDEX IF NOT EXISTS goals_scope_idx    ON public.goals (household_id, scope);

-- 5. RLS: pessoal é invisível para qualquer outra pessoa ----------------------
-- Regra única: dado da casa -> todos da casa; dado pessoal -> só o dono.
DO $$
DECLARE
  t TEXT;
  pols TEXT[];
  p   TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['banks','cards','categories','budgets','goals']
  LOOP
    -- Remove as políticas antigas (household_all) e as de dono, se existirem.
    FOR p IN
      SELECT policyname FROM pg_policies
       WHERE schemaname = 'public' AND tablename = t
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', p, t);
    END LOOP;

    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL TO authenticated
         USING (
           household_id IN (SELECT public.my_household_ids())
           AND (scope = ''house'' OR owner_id = auth.uid())
         )
         WITH CHECK (
           household_id IN (SELECT public.my_household_ids())
           AND (scope = ''house'' OR owner_id = auth.uid())
         )',
      t || '_scoped', t
    );
  END LOOP;
END $$;

-- expenses: mesma regra, agora por `scope` (a coluna `privacy` sai de cena).
DROP POLICY IF EXISTS expenses_owner_all ON public.expenses;
DROP POLICY IF EXISTS expenses_household_read ON public.expenses;
DROP POLICY IF EXISTS expenses_household_insert ON public.expenses;
DROP POLICY IF EXISTS expenses_household_update ON public.expenses;
DROP POLICY IF EXISTS expenses_household_delete ON public.expenses;
DROP POLICY IF EXISTS expenses_scoped_command ON public.expenses;

CREATE POLICY expenses_scoped_command ON public.expenses
  FOR ALL TO authenticated
  USING (
    household_id IN (SELECT public.my_household_ids())
    AND (scope = 'house' OR owner_id = auth.uid())
  )
  WITH CHECK (
    household_id IN (SELECT public.my_household_ids())
    AND (scope = 'house' OR owner_id = auth.uid())
  );

-- `privacy` era a marca antiga; o escopo agora é a única fonte de verdade.
ALTER TABLE public.expenses DROP COLUMN IF EXISTS privacy;

-- 6. Sair da casa não leva o que é pessoal ------------------------------------
-- Antes: sair da casa (ou ser a última pessoa) apagava tudo via CASCADE,
-- inclusive os lançamentos pessoais. Agora o pessoal é "adotado" por uma casa
-- pessoal própria do usuário antes da saída.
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
  solo_id     UUID;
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

  -- Casa pessoal do usuário (criada só se ele ainda não tiver uma).
  SELECT household_id INTO solo_id
    FROM public.household_members
   WHERE user_id = auth.uid() AND household_id <> current_id
   LIMIT 1;

  IF solo_id IS NULL THEN
    INSERT INTO public.households (name, invite_code, owner_id)
    VALUES ('Meu espaço', public.gen_invite_code(), auth.uid())
    RETURNING id INTO solo_id;

    INSERT INTO public.household_members (household_id, user_id, role)
    VALUES (solo_id, auth.uid(), 'owner');
  END IF;

  -- O que é pessoal vai junto com a pessoa.
  UPDATE public.expenses   SET household_id = solo_id WHERE owner_id = auth.uid() AND scope = 'personal';
  UPDATE public.banks      SET household_id = solo_id WHERE owner_id = auth.uid() AND scope = 'personal';
  UPDATE public.cards      SET household_id = solo_id WHERE owner_id = auth.uid() AND scope = 'personal';
  UPDATE public.categories SET household_id = solo_id WHERE owner_id = auth.uid() AND scope = 'personal';
  UPDATE public.budgets    SET household_id = solo_id WHERE owner_id = auth.uid() AND scope = 'personal';
  UPDATE public.goals      SET household_id = solo_id WHERE owner_id = auth.uid() AND scope = 'personal';

  IF other_count = 0 THEN
    -- Última pessoa da casa: leva os dados da casa (ON DELETE CASCADE).
    DELETE FROM public.households WHERE id = current_id AND owner_id = auth.uid();
  END IF;

  DELETE FROM public.household_members
   WHERE household_id = current_id AND user_id = auth.uid();
END;
$$;
GRANT EXECUTE ON FUNCTION public.leave_household() TO authenticated;

-- 7. Cache do PostgREST -------------------------------------------------------
NOTIFY pgrst, 'reload schema';


-- >>>>>>>>>>>>>>>>>>>> cards-metadata-and-realtime <<<<<<<<<<<<<<<<<<<<

ALTER TABLE public.cards
  ADD COLUMN IF NOT EXISTS limit_cents INTEGER CHECK (limit_cents >= 0),
  ADD COLUMN IF NOT EXISTS closing_day INTEGER CHECK (closing_day BETWEEN 1 AND 28),
  ADD COLUMN IF NOT EXISTS due_day INTEGER CHECK (due_day BETWEEN 1 AND 28),
  ADD COLUMN IF NOT EXISTS bank_id TEXT;

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['expenses','banks','cards','members','goals','budgets','categories']
  LOOP
    BEGIN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    EXCEPTION WHEN duplicate_object THEN
      NULL;
    WHEN undefined_object THEN
      NULL;
    END;
  END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';

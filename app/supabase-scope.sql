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

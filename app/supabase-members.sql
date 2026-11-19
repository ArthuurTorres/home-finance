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

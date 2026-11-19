# Casa compartilhada e escopo Casa × Pessoal

## Casa

Uma **casa** (`households`) agrupa as pessoas que compartilham as finanças. Vínculo em `household_members`, com papel **dono** (`owner`) ou **membro**.

| Ação | Como funciona |
|---|---|
| Criar casa | RPC `create_household(p_name)` — quem cria vira dono |
| Entrar | RPC `join_household(p_code)` — usa o código de convite (6 caracteres) |
| Sair | RPC `leave_household()` — leva junto os dados pessoais para uma casa pessoal |
| Renomear / novo código | RPCs `rename_household` e `regenerate_invite_code` (só o dono) |
| Remover alguém | RPC `remove_household_member(p_user_id)` (só o dono) |
| Transferir posse | RPC `transfer_household_ownership(p_user_id)` (só o dono) |

O convite é o **código** mostrado na tela Casa. Quem recebe cria a própria conta e usa o código em "Entrar com código".

## Escopo Casa × Pessoal

Todo dado financeiro declara a que escopo pertence:

- `scope = 'house'` → aparece para todas as pessoas da casa.
- `scope = 'personal'` → só o dono (`owner_id`) enxerga, **garantido pela RLS** — não é um filtro de tela.

Vale para as seis coleções: despesas, receitas (mesma tabela `expenses`), bancos, cartões, metas e orçamento. Categorias também têm dono: cada pessoa pode ter as suas.

### Troca de escopo

O botão **Casa / Pessoal** fica no topo da sidebar. Ao trocar:

1. `setActiveScope` limpa os arrays da store (evita misturar).
2. O efeito do sync reinicia com o novo escopo.
3. A leitura traz `household_id` + aquele escopo; a RLS ainda limita o pessoal ao dono.

O bloco **Balança por Membro** só aparece no escopo Casa — `members` é um rótulo da casa e não tem versão pessoal.

### Ao sair da casa

`leave_household` move os dados `personal` de quem sai para uma casa pessoal própria. Nada de pessoal fica para trás e nada da casa vai junto.

## Detalhe de chave primária

As tabelas com escopo têm `owner_id` na chave primária (ex.: `banks` → `(household_id, owner_id, id)`). Sem isso, dois "Nubank" — um da casa e um pessoal — colidiriam no upsert.

`expenses`, `goals` e `members` continuam com PK por `id`: o id é UUID gerado no cliente, então não colide. Nessas, um gatilho (`normalize_scope_owner`) preenche `owner_id` conforme o escopo.

# Banco de dados

Supabase (PostgreSQL). As migrações ficam em `app/supabase-*.sql` e devem rodar **nesta ordem**:

| # | Arquivo | O que faz |
|---|---|---|
| 1 | `supabase-schema.sql` | Base: `expenses`, `banks`, `cards`, `members`, `categories`, `budgets`, `goals` |
| 2 | `supabase-household.sql` | Casa compartilhada: `households`, `household_members`, `household_id` nas tabelas, RPCs de convite, `profiles` |
| 3 | `supabase-scope.sql` | Escopo Casa × Pessoal: `scope` + `owner_id`, novas chaves primárias, RLS por escopo (remove `privacy`) |
| 4 | `supabase-members.sql` | Gestão de pessoas: remover membro e transferir posse |
| 5 | `supabase-onboarding.sql` | `profiles.onboarded_at` + RPC `finish_onboarding()` |

Todos são idempotentes: podem ser executados de novo sem duplicar nem perder dado (fazem backfill).

## Tabelas

| Tabela | Escopo | Chave primária |
|---|---|---|
| `households` | — | `id` |
| `household_members` | — | `(household_id, user_id)` — papel `owner`/`member` |
| `profiles` | — | `user_id` (1 por login) |
| `expenses` | sim | `id` |
| `banks` | sim | `(household_id, owner_id, id)` |
| `cards` | sim | `(household_id, owner_id, id)` |
| `categories` | sim | `(household_id, owner_id, name)` |
| `budgets` | sim | `(household_id, owner_id, category)` |
| `goals` | sim | `id` |
| `members` | não (rótulo da casa) | `id` |

## RPCs

| Função | Argumentos | Quem pode |
|---|---|---|
| `create_household` | `p_name` | qualquer autenticado |
| `join_household` | `p_code` | quem ainda não tem casa |
| `leave_household` | — | membro (não o dono com outras pessoas) |
| `rename_household` | `p_name` | dono |
| `regenerate_invite_code` | — | dono |
| `remove_household_member` | `p_user_id` | dono |
| `transfer_household_ownership` | `p_user_id` | dono |
| `ensure_profile` | `p_display_name` | qualquer autenticado — cria a linha de perfil se faltar |
| `update_my_profile` | `p_phone`, `p_avatar`, `p_color` | o próprio usuário (`auth.uid()`) |
| `finish_onboarding` | — | o próprio usuário |
| `my_household_ids` | — | interno (usado pela RLS) |

Segurança: nenhuma RPC aceita id de outra pessoa como "quem sou eu" — sempre usam `auth.uid()`.

## RLS

Regra geral das tabelas com escopo:

```sql
USING (
  household_id IN (SELECT my_household_ids())
  AND (scope = 'house' OR owner_id = auth.uid())
)
```

Ou seja: o dado da casa é visível a todos os integrantes; o pessoal só ao dono. A garantia é do banco, não da interface.

## Como aplicar

O caminho padronizado é a CLI do Supabase (`supabase db push`), com os arquivos em `supabase/migrations/`. Enquanto isso não for feito, o projeto aplica pelo editor SQL do Supabase ou pela Management API.

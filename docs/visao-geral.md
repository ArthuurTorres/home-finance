# Visão geral

Aplicativo de finanças de uma casa: despesas, receitas, contas fixas, cartões de crédito, bancos, metas e orçamento. Cada pessoa da casa entra com o próprio e-mail e senha.

## Fluxo de entrada

1. Login (e-mail/senha ou cadastro).
2. O app resolve a **casa** da pessoa (`fetchMyHousehold`).
   - Se já tem casa → entra direto.
   - Se não tem → abre a tela **Casa**, com duas opções: criar uma casa ou entrar com o código de convite.
3. Com a casa resolvida, a sincronização começa.
4. Quem nunca concluiu o tour de boas-vindas vê o **onboarding** uma vez (ver [onboarding.md](onboarding.md)).

## Telas

A navegação principal fica na sidebar, em três abas:

| Aba | Conteúdo |
|---|---|
| **Geral** | Resumo do mês, saldo por banco, cartões, pagamentos fixos, balança por membro, gráficos |
| **Fixas** | Calendário das contas que se repetem todo mês |
| **Cartões** | Faturas, compras parceladas e limite |

No rodapé da sidebar ficam os gerenciadores: Casa, Perfil, Bancos, Cartões e Categorias.

## Estado e dados

- **`store/useExpenseStore.ts`** (zustand): estado em memória + persistência local (localStorage). Guarda o `householdId` e o `activeScope`.
- **`lib/sync.ts`**: conversa com o Supabase. Lê paginado, grava em lote e apaga o que foi removido (prune).
- **`lib/syncBridge.ts`**: dispara a gravação com debounce e repete em caso de falha.

Regra importante: os componentes leem direto da store, e a store contém **apenas o escopo ativo**. Trocar de escopo limpa os arrays e o sync recarrega do banco — por isso nenhuma tela precisa saber que o escopo existe.

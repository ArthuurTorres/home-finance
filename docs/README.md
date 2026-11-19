# Home Finance — documentação

Controle financeiro de uma casa, com cada pessoa tendo seu próprio login.

## Por onde começar

| Documento | Assunto |
|---|---|
| [visao-geral.md](visao-geral.md) | O que o app faz hoje e como está organizado |
| [casa-e-pessoal.md](casa-e-pessoal.md) | Casa compartilhada, convite e o escopo Casa × Pessoal |
| [banco.md](banco.md) | Tabelas, RPCs e RLS |
| [onboarding.md](onboarding.md) | Tour de boas-vindas e vídeo |
| [comandos.md](comandos.md) | Rodar, testar e publicar |

## Estrutura do repositório

```
home-finance/
├── app/                  # o projeto (Vite + React + TypeScript)
│   ├── src/
│   │   ├── components/   # telas e blocos
│   │   ├── lib/          # supabase, sync, household, profile, onboarding
│   │   ├── store/        # estado global (zustand)
│   │   └── utils/        # cálculos financeiros e helpers
│   └── supabase-*.sql    # migrações, na ordem em que devem rodar
├── docs/                 # esta documentação
└── .github/workflows/    # integração contínua
```

O app fica em `app/`: é lá que existe o `package.json`. A raiz do repositório não tem.

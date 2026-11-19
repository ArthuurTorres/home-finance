# Comandos

Tudo roda a partir de `app/` (é onde fica o `package.json`).

```bash
cd app
npm install          # só na primeira vez
npm run dev          # servidor de desenvolvimento (Vite, padrão: http://localhost:5173)
```

## Verificações

| Comando | O que faz |
|---|---|
| `npm run typecheck` | Tipagem (`tsc -p tsconfig.app.json --noEmit`) |
| `npm test` | Testes unitários (vitest) |
| `npm run lint` | Lint (oxlint) |
| `npm run build` | Build de produção (`tsc -b && vite build`) |
| `npm run preview` | Serve o build localmente |

Antes de considerar qualquer mudança concluída, rode os quatro primeiros.

Rode também da raiz, quando quiser o atalho sem entrar na pasta:

```bash
npm --prefix app run typecheck
```

## Testes

Vitest, arquivos `*.test.ts` ao lado do código testado.

| Arquivo | Cobre |
|---|---|
| `src/utils/finance.test.ts` | Cálculos financeiros |
| `src/utils/categoryIcons.test.ts` | Ícones de categoria |
| `src/lib/sync.test.ts` | Sincronização (paginação, snapshot, escopo) |

## Migrações do banco

Os arquivos `app/supabase-*.sql` rodam na ordem descrita em [banco.md](banco.md). São idempotentes.

## Integração contínua

`.github/workflows/ci.yml` roda typecheck, lint, testes e build a cada push na `main`.

## Variáveis de ambiente

`app/.env` guarda a URL do projeto Supabase e a chave pública (anon). O arquivo não é versionado — o par de chaves está no painel do Supabase, em *Project Settings → API*.

Nunca coloque a chave `service_role` no app: ela ignora a RLS.

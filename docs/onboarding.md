# Onboarding

Tour de boas-vindas exibido **uma vez**, só para quem nunca viu. Serve de tutorial animado e é a base visual do vídeo.

## Arquivos

| Arquivo | Papel |
|---|---|
| `app/src/lib/onboarding.ts` | Serviço: lê `profiles.onboarded_at` e grava em `finish_onboarding()` |
| `app/src/components/OnboardingTour/OnboardingTour.tsx` | O tour: 7 passos, navegação e render das cenas |
| `app/src/components/OnboardingTour/TransactionDemo.tsx` | Cena animada de "registrar despesa", pura em função do progresso |

## Quando aparece

Em `App.tsx`, depois da casa resolvida:

1. `loadOnboarding()` lê o perfil.
2. Se `onboarded_at` for `null` → abre o tour (`tourOpen`).
3. Ao concluir (ou fechar), chama `finishOnboarding()`, que grava a data. O tour não volta mais.

Contas que já existiam antes da migração foram marcadas como concluídas — o pedido era só para usuários novos.

## Rever o tour

Em **Perfil → Rever o tour**. Nesse modo (`preview`), o tour abre sem gravar `onboarded_at`.

## Passos

| # | Tema | Cena |
|---|---|---|
| 1 | Boas-vindas | Grade das capacidades do app |
| 2 | Três abas | Geral / Fixas / Cartões |
| 3 | **Registrar despesa** | Animação do formulário sendo preenchido |
| 4 | Casa e Pessoal | Alternador de escopo |
| 5 | Bancos, cartões, categorias | Cartões ilustrativos |
| 6 | Casa compartilhada | Convite por código e papéis |
| 7 | Tudo pronto | Atalho para começar |

A cena do passo 3 é a que ensina o processo de verdade: mostra o botão "Nova despesa", o formulário com descrição, valor e categoria sendo digitados, e o item aparecendo na lista.

## Design da animação

`TransactionDemo` recebe **apenas** `progress` (0 a 1) e desenha o estado correspondente. Isso tem duas consequências práticas:

- No app, o tour avança o progresso com o tempo (`DEMO_MS` por ciclo).
- Na captura do vídeo, o mesmo componente é renderizado quadro a quadro com o progresso fixo — a animação do vídeo é a mesma da tela, não uma segunda implementação.

## Vídeo

O MP4 é gerado a partir dessa cena: página de captura com o componente em progresso controlado, screenshots sequenciais via CDP e montagem com `ffmpeg`.

| Item | Valor |
|---|---|
| arquivo | `app/public/onboarding.mp4` |
| origem | `TransactionDemo` (mesmo componente do app) |
| ferramenta | `ffmpeg` |

Se o vídeo ainda não existir, o tour continua funcionando — ele é a fonte, o vídeo é um extra.

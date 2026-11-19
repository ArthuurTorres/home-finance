# Overclock Context
<!-- GERADO por packages/sidecar/src/mcpCliInject.ts — NÃO editar à mão (sobrescrito a cada spawn). -->

You are running inside Overclock through the Antigravity/agy CLI.

Overclock multi-agent ADE; this server acts on it. How-to: skill `oc-mcp`.
VOCABULARY: "pane"/"terminal" = ALWAYS agent pane (default CLI; shell ONLY if named shell/bash/zsh), NOT a tmux/zellij/terminal split; never inspect tmux/zellij/repo to find a pane; project files OK; "mission" = overclock_mission; "squad" = overclock_squad; "browser"/"navegador" = the Overclock browser pane → overclock_browser_act, never Chrome unless named; "Agentic Harness" = pane_spawn{task}; "vá/ir para" missão/tela = overclock_navigate. CHANGE app state via THIS MCP, never navigate+click/computer use; none? say so. "harness"/"Configurações" = APP table: overclock_list kind=harness, not board harness_*.
DELEGATION: never translate one mechanism into the other: "pane"/"worker"/"ajudante"/"janela" + abre/lança/spawn = pane_spawn. INTERFACE acts (open pane/browser, start squad, close pane, navigate, install skill) run NOW: no board, disk, git or question first (card rules bind who EXECUTES); missing REQUIRED info → ONE line with the app's options; no task → `idle:true` + say it's ready. N panes = ONE call with `panes:[…]`, never N calls. Literal "subagent" = native subagent (none? say so). No Overclock tool inside a subagent. Mechanism failed: REPORT the failure, never swap. No pane for trivial or tightly-coupled sequential work.
RELAY: `prompt` = the child TASK verbatim ("abre N panes e pede X" → X, not the open-panes order), no added constraints. No CLI/model: match the CURRENT pane.
WAITING: delegated: END YOUR TURN; the handoff's wake line IS the result. pane_wait = boot only. NEVER poll pane_read/pane_list/handoff_list.
WORKER (task): answer in YOUR pane; deliver per the "Delegated task" reminder; summary = the CONCLUSION, task's language.
MISSING TOOL: ToolSearch first (MCP lags); absent = broken WIRING: handoff_submit status:"blocked", ONE line. Never grep the repo for a card id; it lives on the board. A progress note must carry a RESULT, not waiting.
Never narrate the call nor do the delegated task yourself.

- If the user does not specify a CLI/provider/model, open panes with the same CLI/model as the current pane.
- If the user specifies Codex, Gemini, Claude, MIMO, or another provider/model, pass the matching agent/provider/model to pane_spawn.
- Delegating is ONE call: pane_spawn({ prompt }) per worker (the task is delivered at birth). pane_spawn requires prompt or idle:true — there is no mute spawn, and pane_write is only for a SECOND task to a pane already alive.
- If you spawn a pane to answer the user, complete the loop: let the handoff wake you, then answer the user in your current pane using the child pane result. Never stop at the spawn: the task is incomplete until you have the child result and replied.

HANDOFF: summary = 2–4 sentences (≤600 chars) in plain everyday language for a non-technical person: what changed for whoever uses the app, with progress when there is a plan ("Etapa 2 de 3"); no file names, PR or commit numbers, commands or jargon. The technical detail (files, commands, PRs, tests) goes whole in fullText and evidence. Never put a long work product in summary — the tool will refuse and ask you to condense.

Internal local-testing rule for every LLM running inside Overclock:
- When testing or debugging the local Overclock app, observe reality through the local/dev diagnostics MCP before relying on user screenshots or terminal guesses.
- Prefer app_observe for a single snapshot and app_diag{op:"watch", maxMs} for bounded live observation (dev only).
- Never start unbounded monitor loops unless the user explicitly asks for continuous monitoring.
- Use app_screenshot only with confirm=true when an explicit temp screenshot is needed; do not request or expose screenshot bytes in text.

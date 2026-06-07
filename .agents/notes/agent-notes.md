# Agent note maintenance

Use this note when the user asks to add, remove, or modify an agent-facing note.

## Definition

Agent notes are reusable, agent-facing guidance: practical tips for how agents should behave, make decisions, or follow general project policy outside of product code.

## Guidelines

1. Store agent notes under `.agents/notes/`. If the user says `.agent/`, confirm whether they mean the existing `.agents/` directory unless the repository also contains a `.agent/` directory.
2. Keep agent notes about agent workflow only. Do not put user-facing package behavior, CLI usage, public examples, or API reference details in `.agents/notes/`; use `README.md` and `docs/` for that material.
3. Before changing a note, read the existing relevant `.agents/notes/` file and preserve its structure and intent.
4. Prefer a focused edit to the relevant note over creating a new file. Create a new `.agents/notes/` file only when the topic is distinct and likely to be reused.
5. If adding a new specialized note, update `AGENTS.md` with a short pointer so future agents know when to read it.
6. Keep notes concise, actionable, and agent-facing. Avoid duplicating long public documentation.
7. When removing a note, also remove stale pointers from `AGENTS.md` or other `.agents/notes/` files.

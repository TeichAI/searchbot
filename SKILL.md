# SearchBot CLI Search Skill

Use this skill when an agent needs current web information, source URLs, or page-level evidence via the `searchbot` CLI.

## When to use

- Use `searchbot web` to find candidate sources for a query.
- Use `searchbot page` to extract relevant text from a specific URL.
- Use `searchbot find` to verify whether specific terms or phrases appear on a page.
- Use `searchbot ask` only when you want SearchBot's model-driven search loop to research and summarize. This requires `OPENROUTER_API_KEY`.

For deterministic agent workflows, prefer direct tool commands (`web`, `page`, `find`) because they return JSON and do not require an LLM API key.

## Availability

Prefer an installed binary:

```bash
searchbot --help
```

If it is not installed, use npx:

```bash
npx @teichai/searchbot@latest --help
```

## Direct search commands

### Web search

```bash
searchbot web "latest TypeScript release" --max-results 5
searchbot web "gpt-oss-20b openrouter" --site openrouter.ai --max-results 5
```

Returns JSON with normalized search results. Use result URLs as candidates for follow-up `page` or `find` commands.

### Search inside a page

```bash
searchbot page "https://example.com" --query "domain examples" --max-chars 4000 --max-chunks 5
```

Use this after `web` to extract compact evidence from a known URL. Add `--full` when you need broader extracted page text:

```bash
searchbot page "https://example.com" --full --max-chars 8000
```

### Verify terms on a page

```bash
searchbot find "https://example.com" "documentation" "examples" --max-matches 8
```

Use this to confirm exact phrases or terms before citing a page.

## Model-driven research

Requires `OPENROUTER_API_KEY`.

```bash
OPENROUTER_API_KEY=sk-or-... searchbot ask "Find recent information about TypeScript" \
  --model openai/gpt-oss-20b \
  --save-trace trace.json
```

Useful options:

```bash
searchbot ask "Question" --json
searchbot ask "Question" --debug
searchbot ask "Question" --disable-tool pageFind
searchbot ask "Question" --no-default-tools --config ./searchbot.config.mjs
```

Default model: `openai/gpt-oss-20b`.

## Recommended agent workflow

1. Run `searchbot web "query" --max-results 5`.
2. Pick authoritative or primary-source URLs from the JSON output.
3. Run `searchbot page "URL" --query "specific topic"` on the best URLs.
4. If exact verification matters, run `searchbot find "URL" "phrase one" "phrase two"`.
5. Summarize using only evidence you inspected, and include source URLs.

## Output handling tips

- Commands print JSON except `ask` without `--json`.
- Pipe through `jq` when available:

```bash
searchbot web "site status" --max-results 3 | jq '.results[] | {title, url}'
```

- Treat search snippets as leads, not final proof. Prefer `page` or `find` output before making factual claims.
- If a command fails because of network timeout, retry with fewer results or a more specific query.

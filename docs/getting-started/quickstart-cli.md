# CLI quickstart

Create a new custom harness project:

```bash
npx @teichai/searchbot init my-harness
cd my-harness
npm install
```

Set your OpenRouter key and ask a question:

```bash
OPENROUTER_API_KEY=sk-or-... npx @teichai/searchbot ask "What is OpenRouter?"
```

Direct tool commands:

```bash
npx @teichai/searchbot web "latest TypeScript release"
npx @teichai/searchbot page "https://example.com" --query "examples"
npx @teichai/searchbot find "https://example.com" "example"
```

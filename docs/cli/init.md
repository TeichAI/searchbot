# `searchbot init`

Create a new importable SearchBot harness project, similar to `npx create-*` workflows.

```bash
npx @teichai/searchbot init my-harness
cd my-harness
npm install
cp .env.example .env
npm run dev -- "Introduce yourself"
```

Options:

```bash
searchbot init [directory] --name my-package-name
searchbot init [directory] --force
```

The generated project includes TypeScript, `tsx`, an OpenRouter client, and a starter custom `echo` tool wired into `createHarness()`.

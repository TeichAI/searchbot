# Publishing

The intended NPM package name is `@teichai/searchbot` and the CLI binary remains `searchbot`.

Before publishing:

```bash
npm run build
npm run typecheck
npm test
npm pack --dry-run
```

If NPM requires lowercase scope names, publish using the registered lowercase scope while keeping TeichAI as project branding.

# Release preparation

This file contains agent-facing release procedure notes for `@teichai/searchbot`.

For current public package behavior, CLI options, examples, and API details, refer to `README.md` and `docs/`. Those files should reflect the most recent committed user-facing information; do not duplicate that reference material here unless it is needed for agent workflow.

## Checklist

Use these steps before publishing a new `@teichai/searchbot` release to NPM.

1. Confirm package identity is lowercase:

   ```bash
   node -p "require('./package.json').name"
   # @teichai/searchbot
   ```

   Do not publish as `@TeichAI/searchbot`; NPM package names cannot contain capital letters.

2. Check the currently published version:

   ```bash
   npm view @teichai/searchbot version --registry=https://registry.npmjs.org/
   npm view @teichai/searchbot dist-tags --json --registry=https://registry.npmjs.org/
   ```

3. Bump the version in `package.json`.

4. Update generated-harness dependency version in `src/cli/init.ts`:

   ```ts
   const SEARCHBOT_VERSION = '^<new-version>';
   ```

5. Update any tests that assert the generated dependency version, especially `test/init.test.ts`.

6. Refresh the lockfile:

   ```bash
   npm install --package-lock-only
   ```

7. Run validation:

   ```bash
   npm run build
   npm run typecheck
   npm test
   node dist/cli.js -V
   npm publish --dry-run
   ```

8. Inspect the dry-run output. Confirm it includes expected public files such as:

   - `LICENSE`
   - `README.md`
   - `SKILL.md`
   - `dist/`
   - `docs/`
   - `package.json`

   Confirm it does **not** include planning/private files such as `PLAN.md`.

9. Publish only after the dry run succeeds:

   ```bash
   npm publish
   ```

10. Verify the published version:

    ```bash
    npm view @teichai/searchbot version --registry=https://registry.npmjs.org/
    npm view @teichai/searchbot dist-tags --json --registry=https://registry.npmjs.org/
    ```

11. Smoke test install and CLI behavior:

    ```bash
    npm uninstall -g @teichai/searchbot || true
    npm install -g @teichai/searchbot@latest --registry=https://registry.npmjs.org/
    searchbot -V
    searchbot --help
    ```

12. Smoke test `init` output:

    ```bash
    tmpdir=$(mktemp -d)
    searchbot init "$tmpdir/harness"
    grep -R "@TeichAI/searchbot\|@teichai/searchbot" "$tmpdir/harness/package.json" "$tmpdir/harness/src/index.ts"
    ```

    The generated files should reference only lowercase `@teichai/searchbot`.

## Notes

- Keep the CLI binary name as `searchbot`.
- Keep `publishConfig.access` set to `public` for scoped package publishing.
- `OG_PLAN.md` is historical reference; do not edit it during release prep.
- The CLI version should come from `package.json`; avoid hardcoded CLI versions.

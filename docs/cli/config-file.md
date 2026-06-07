# Config file

SearchBot looks for:

```txt
searchbot.config.mjs
searchbot.config.js
searchbot.config.cjs
.config/searchbot.config.mjs
.config/searchbot.config.js
.config/searchbot.config.cjs
```

Example:

```js
import { defineSearchBotConfig } from '@teichai/searchbot';

export default defineSearchBotConfig({
  model: 'openai/gpt-oss-20b',
  tools: { includeDefaults: true, disable: ['pageFind'] }
});
```

Use `--config ./path/to/config.mjs` to choose a file explicitly.

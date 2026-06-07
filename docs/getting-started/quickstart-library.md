# Library quickstart

```ts
import { createSearchBot } from '@teichai/searchbot';

const bot = createSearchBot({
  openRouterApiKey: process.env.OPENROUTER_API_KEY!,
  model: 'openai/gpt-oss-20b'
});

const result = await bot.ask('What is OpenRouter?');
console.log(result.finalAnswer);
```

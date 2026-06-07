# Basic library example

```ts
import { createSearchBot } from '@teichai/searchbot';

const bot = createSearchBot({ openRouterApiKey: process.env.OPENROUTER_API_KEY! });
const result = await bot.ask('What is OpenRouter?');
```

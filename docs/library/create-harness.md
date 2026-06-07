# `createHarness()`

```ts
import { createHarness, createToolRegistry } from '@teichai/searchbot/core';

const harness = createHarness({
  client: myClient,
  model: 'my-model',
  systemPrompt: 'Use tools when helpful.',
  tools: createToolRegistry().add(myTool)
});
```

The base harness does not require OpenRouter or the built-in search tools.

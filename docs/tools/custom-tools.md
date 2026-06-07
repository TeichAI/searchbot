# Custom tools

```ts
import { createTool } from '@teichai/searchbot';

const tool = createTool({
  name: 'echo',
  description: 'Echo text.',
  parameters: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] },
  async execute(input: { text: string }) {
    return { text: input.text };
  }
});
```

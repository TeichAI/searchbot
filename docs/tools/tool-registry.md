# Tool registry

```ts
import { createToolRegistry } from '@teichai/searchbot/core';

const tools = createToolRegistry()
  .add(myTool)
  .replace(otherTool)
  .disable('oldTool')
  .build();
```

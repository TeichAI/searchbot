# Custom provider

```ts
const client = {
  async complete(input) {
    return { role: 'assistant', content: 'Hello' };
  }
};
```

Pass it to `createHarness({ client, model })` or `createSearchBot({ client })`.

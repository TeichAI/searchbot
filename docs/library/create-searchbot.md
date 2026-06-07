# `createSearchBot()`

```ts
const bot = createSearchBot({
  openRouterApiKey,
  model: 'openai/gpt-oss-20b',
  tools: { includeDefaults: true, disable: ['pageFind'] }
});
```

By default, SearchBot includes `webSearch`, `pageSearch`, and `pageFind`.

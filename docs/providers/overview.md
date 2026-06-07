# Providers

A provider implements `ModelClient`:

```ts
type ModelClient = {
  complete(input: ChatCompletionInput): Promise<SearchBotMessage>;
};
```

OpenRouter is built in. Custom providers can be passed to `createHarness()` or `createSearchBot()`.

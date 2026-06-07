# Disabling tools

```ts
createSearchBot({
  openRouterApiKey,
  tools: { includeDefaults: true, disable: ['pageFind'] }
});
```

Disable all defaults:

```ts
createSearchBot({
  openRouterApiKey,
  tools: { includeDefaults: false, add: [myTool] }
});
```

# Traces and results

Agent calls return:

```ts
type Result = {
  finalAnswer: string;
  trace: unknown;
};
```

SearchBot traces include evidence and citation validation. Harness traces include messages and final answer.

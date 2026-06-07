# SearchBot Implementation Plan

## 1. Goal

Build `searchbot`: a minimal TypeScript search-agent harness with a simple CLI. The harness lets a reasoning-capable model call search tools repeatedly to collect information, research topics, and answer questions.

Initial supported tools:

- `webSearch`: search the web using DuckDuckGo HTML results and return normalized JSON.
- `pageSearch`: fetch/search a specific page and return relevant extracted text/snippets.

Inference provider:

- OpenRouter API.
- Include OpenRouter app attribution headers:
  - `HTTP-Referer: https://github.com/TeichAI/SearchBot`
  - `X-Title: SearchBot by Tei`

Primary deliverable:

- A small, clean TypeScript library and CLI suitable for experimentation and future training-data collection.

---

## 2. Design Principles

1. **Minimal but complete**: keep the harness small enough to understand and modify.
2. **Tool-call loop first**: support multiple sequential tool calls before producing a final answer.
3. **Provider abstraction**: start with OpenRouter, but keep model invocation isolated.
4. **Structured tool results**: all tools return JSON-compatible objects.
5. **Training-friendly traces**: every run can be serialized as messages, tool calls, tool results, and final answer.
6. **Safe defaults**: timeouts, result limits, user-agent headers, and controlled HTML extraction.

---

## 3. Proposed Project Structure

```txt
searchbot/
  PLAN.md
  package.json
  tsconfig.json
  .env.example
  README.md
  src/
    index.ts
    cli.ts
    agent/
      searchbot.ts
      types.ts
      prompts.ts
      toolLoop.ts
    providers/
      openrouter.ts
      types.ts
    tools/
      index.ts
      types.ts
      webSearch.ts
      pageSearch.ts
    utils/
      fetch.ts
      html.ts
      json.ts
      logger.ts
  test/
    webSearch.test.ts
    pageSearch.test.ts
    toolLoop.test.ts
```

---

## 4. Dependencies

Runtime dependencies:

- `commander` or `cac` for CLI parsing.
- `dotenv` for local environment loading.
- `zod` for validating config and tool input.
- `cheerio` for parsing DuckDuckGo HTML and web pages.
- `html-to-text` or custom Cheerio extraction for readable page text.
- `undici` or Node 18+ native `fetch`.

Development dependencies:

- `typescript`
- `tsx`
- `vitest`
- `@types/node`
- `eslint` / `prettier` optional but recommended.

---

## 5. Environment Configuration

Create `.env.example`:

```env
OPENROUTER_API_KEY=sk-or-...
SEARCHBOT_MODEL=openrouter/auto
SEARCHBOT_MAX_TOOL_STEPS=8
SEARCHBOT_TIMEOUT_MS=20000
```

Config fields:

```ts
type SearchBotConfig = {
  openRouterApiKey: string;
  model: string;
  maxToolSteps: number;
  timeoutMs: number;
  debug?: boolean;
};
```

---

## 6. Core Types

Define shared message and tool types in `src/agent/types.ts` and `src/tools/types.ts`.

```ts
type Role = 'system' | 'user' | 'assistant' | 'tool';

type SearchBotMessage = {
  role: Role;
  content: string;
  name?: string;
  tool_call_id?: string;
  tool_calls?: ToolCall[];
};

type ToolCall = {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
};

type ToolDefinition = {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
};

type ToolHandler = (input: unknown, ctx: ToolContext) => Promise<unknown>;
```

---

## 7. OpenRouter Provider

Implement `src/providers/openrouter.ts`.

Responsibilities:

1. Send chat-completions requests to OpenRouter.
2. Pass model name, messages, and tool definitions.
3. Support reasoning models by not assuming every assistant message has immediate final text.
4. Preserve raw response metadata where useful.
5. Add required headers.

Endpoint:

```txt
POST https://openrouter.ai/api/v1/chat/completions
```

Headers:

```ts
{
  Authorization: `Bearer ${apiKey}`,
  'Content-Type': 'application/json',
  'HTTP-Referer': 'https://github.com/TeichAI/SearchBot',
  'X-Title': 'SearchBot by Tei'
}
```

Request body shape:

```ts
{
  model,
  messages,
  tools,
  tool_choice: 'auto'
}
```

---

## 8. Agent Prompt

Create `src/agent/prompts.ts`.

Initial system prompt:

```txt
You are SearchBot, a careful search agent. Use webSearch to find candidate sources and pageSearch to inspect specific pages. You may call multiple tools in sequence. Prefer primary sources and cite URLs in final answers. If search results are insufficient, say what is missing. Keep final answers concise and evidence-based.
```

Prompt goals:

- Encourage multi-step searching.
- Encourage use of page inspection after broad web search.
- Require final source URLs as inline citation tokens only.
- Avoid hallucinated citations.

Citation format:

```txt
Claim supported by a source. [cite:https://example.com/source]
Claim supported by two sources. [cite:https://example.com/a] [cite:https://example.com/b]
```

Citation rules:

- Use inline citations only; no footer, bibliography, numbered references, or markdown reference list.
- Put citations at the end of the sentence they support.
- Use exact tokens matching `[cite:https://...]` so UIs can parse them easily.
- Use only URLs from tool results.

---

## 9. Tool Loop

Implement `src/agent/toolLoop.ts`.

Algorithm:

1. Start messages with system prompt and user question.
2. Call OpenRouter with available tools.
3. If assistant returns no tool calls, return final answer.
4. If assistant returns tool calls:
   - Append assistant message with tool calls.
   - For each tool call:
     - Parse JSON arguments.
     - Validate tool exists.
     - Execute tool.
     - Append a `tool` message with JSON result.
5. Repeat until final answer or `maxToolSteps` is reached.
6. If max steps reached, make one final model call without tools or ask model to summarize from collected evidence.

Important behavior:

- Support multiple tool calls in a single assistant turn.
- Catch tool errors and return structured error objects to the model.
- Store an execution trace for future training data.

Trace shape:

```ts
type SearchBotTrace = {
  input: string;
  model: string;
  startedAt: string;
  completedAt?: string;
  messages: SearchBotMessage[];
  finalAnswer?: string;
  error?: string;
};
```

---

## 10. `webSearch` Tool

File: `src/tools/webSearch.ts`

Purpose:

Search DuckDuckGo HTML and return structured search results.

Input schema:

```ts
{
  query: string;
  maxResults?: number; // default 5, max 10
}
```

Implementation details:

1. Build URL:

```txt
https://duckduckgo.com/html/?q=${encodeURIComponent(query)}
```

2. Fetch with headers:

```ts
{
  'User-Agent': 'SearchBot/0.1 (+https://github.com/TeichAI/SearchBot)',
  'Accept': 'text/html'
}
```

3. Parse with Cheerio.
4. Extract result rows from DuckDuckGo HTML selectors:
   - `.result`
   - `.result__a`
   - `.result__snippet`
   - `.result__url`
5. Normalize redirect URLs if DuckDuckGo wraps result links.
6. Return JSON:

```ts
{
  query: string;
  results: Array<{
    title: string;
    url: string;
    snippet?: string;
    displayUrl?: string;
  }>;
}
```

Error result:

```ts
{
  query: string;
  results: [];
  error: {
    message: string;
    code?: string;
  }
}
```

Testing:

- Unit-test parsing using saved HTML fixtures.
- Test URL normalization.
- Avoid relying only on live DuckDuckGo in CI.

---

## 11. `pageSearch` Tool

File: `src/tools/pageSearch.ts`

Purpose:

Fetch a page and return useful text relevant to an optional query.

Input schema:

```ts
{
  url: string;
  query?: string;
  maxChars?: number; // default 6000, max 12000
}
```

Implementation details:

1. Validate URL is `http:` or `https:`.
2. Fetch with timeout and SearchBot user-agent.
3. Check content type:
   - Handle `text/html` first.
   - For plain text, return trimmed text.
   - For PDFs or unsupported content, return a structured unsupported-content error initially.
4. Parse HTML with Cheerio.
5. Remove noisy tags:
   - `script`, `style`, `noscript`, `svg`, `nav`, `footer`, `header`, `form`.
6. Extract:
   - page title
   - meta description
   - headings
   - visible body text
7. If `query` is provided:
   - Split text into chunks/paragraphs.
   - Score chunks by keyword overlap with query.
   - Return top relevant chunks.
8. Return JSON:

```ts
{
  url: string;
  title?: string;
  description?: string;
  content: string;
  chunks?: Array<{
    text: string;
    score: number;
  }>;
}
```

Testing:

- Use local HTML fixtures.
- Test irrelevant tag removal.
- Test query-based chunk ranking.

---

## 12. CLI

File: `src/cli.ts`

Command name:

```txt
searchbot
```

Initial commands:

### Ask a question

```bash
searchbot ask "What is OpenRouter?"
```

Options:

```txt
-m, --model <model>        OpenRouter model name
-s, --max-steps <number>   Maximum tool-call rounds
--json                     Print full JSON trace
--debug                    Print tool calls and intermediate results
```

Behavior:

- Load `.env`.
- Validate `OPENROUTER_API_KEY`.
- Run the agent.
- Print final answer by default.
- Print trace when `--json` is set.

### Direct web search

```bash
searchbot web "latest TypeScript release" --max-results 5
```

Useful for testing the `webSearch` tool without model inference.

### Direct page search

```bash
searchbot page "https://example.com" --query "domain examples"
```

Useful for testing the `pageSearch` tool without model inference.

---

## 13. Library API

File: `src/index.ts`

Export:

```ts
export { createSearchBot } from './agent/searchbot';
export { webSearch } from './tools/webSearch';
export { pageSearch } from './tools/pageSearch';
export type { SearchBotConfig, SearchBotTrace } from './agent/types';
```

Usage:

```ts
import { createSearchBot } from 'searchbot';

const bot = createSearchBot({
  openRouterApiKey: process.env.OPENROUTER_API_KEY!,
  model: 'openrouter/auto'
});

const result = await bot.ask('Find recent information about TypeScript 5.8');
console.log(result.finalAnswer);
```

---

## 14. Training Data Readiness

Although the first milestone is only the harness, structure traces so they can later become training examples for a small model.

For every run, optionally save:

```json
{
  "input": "user question",
  "messages": [],
  "toolCalls": [],
  "toolResults": [],
  "finalAnswer": "...",
  "metadata": {
    "model": "...",
    "createdAt": "..."
  }
}
```

Future CLI option:

```bash
searchbot ask "..." --save-trace traces/run-001.json
```

Future dataset formats:

- OpenAI-style chat messages with tool calls.
- JSONL traces for supervised fine-tuning.
- Preference pairs comparing good and bad search trajectories.

---

## 15. Error Handling

Handle these cases explicitly:

- Missing `OPENROUTER_API_KEY`.
- OpenRouter HTTP errors.
- Invalid or malformed tool-call JSON.
- Unknown tool name.
- Tool timeout.
- DuckDuckGo HTML layout changes.
- Empty search results.
- Invalid URLs.
- Unsupported content types.
- Max tool steps reached.

Tool errors should be returned to the model as JSON, not thrown through the whole agent loop unless unrecoverable.

---

## 16. Testing Plan

Use `vitest`.

Tests:

1. `webSearch`
   - Parses fixture HTML into normalized results.
   - Handles empty result pages.
   - Decodes DuckDuckGo redirect URLs.
2. `pageSearch`
   - Extracts title, description, headings, and body text.
   - Removes noisy tags.
   - Ranks chunks when query is provided.
   - Rejects invalid URL protocols.
3. `toolLoop`
   - Executes one tool call.
   - Executes multiple sequential tool calls.
   - Handles tool errors.
   - Stops at `maxToolSteps`.
4. `openrouter`
   - Sends required attribution headers.
   - Serializes tools correctly.

---

## 17. Implementation Milestones

### Milestone 1: Project scaffold

- Add `package.json`, `tsconfig.json`, `.env.example`.
- Set up `src/index.ts` and CLI entry.
- Add basic README usage.

### Milestone 2: Tools

- Implement shared tool types.
- Implement `webSearch`.
- Implement `pageSearch`.
- Add direct CLI commands for both tools.

### Milestone 3: OpenRouter provider

- Implement chat-completions client.
- Add required OpenRouter headers.
- Add request/response types.
- Add basic error handling.

### Milestone 4: Agent loop

- Implement system prompt.
- Implement repeated tool-call loop.
- Support multiple tool calls per assistant message.
- Return final answer and trace.

### Milestone 5: CLI polish

- Implement `searchbot ask`.
- Add `--json`, `--debug`, `--model`, and `--max-steps`.
- Improve error messages.

### Milestone 6: Tests and fixtures

- Add Vitest.
- Add HTML fixtures.
- Add unit tests for parsers and loop behavior.

### Milestone 7: Trace export

- Add optional `--save-trace`.
- Document trace format for future training.

---

## 18. Initial Package Scripts

```json
{
  "scripts": {
    "dev": "tsx src/cli.ts",
    "build": "tsc",
    "start": "node dist/cli.js",
    "test": "vitest run",
    "typecheck": "tsc --noEmit"
  },
  "bin": {
    "searchbot": "dist/cli.js"
  }
}
```

---

## 19. Acceptance Criteria

The initial implementation is complete when:

1. `searchbot web "query"` returns DuckDuckGo results as JSON.
2. `searchbot page "https://example.com"` returns extracted page text as JSON.
3. `searchbot ask "question"` can call tools through OpenRouter and produce a final answer.
4. The OpenRouter request includes:
   - `HTTP-Referer: https://github.com/TeichAI/SearchBot`
   - `X-Title: SearchBot by Tei`
5. The agent supports multiple tool calls across multiple turns.
6. Full traces can be represented in memory and optionally printed with `--json`.
7. Core behavior is covered by unit tests.

---

## 20. Future Enhancements

- Add result caching.
- Add robots.txt awareness and crawl-delay handling.
- Add PDF text extraction.
- Add domain allow/block lists.
- Add source-quality scoring.
- Add local reranking for page chunks.
- Add streaming CLI output.
- Add interactive REPL mode.
- Add benchmark tasks for evaluating small search models.
- Add dataset export commands for fine-tuning.
- Add browser-based extraction for JavaScript-heavy pages.

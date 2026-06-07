# Errors

Common errors:

- Missing `OPENROUTER_API_KEY`: set the env var or provide `openRouterApiKey` in config.
- Unknown tool: the model requested a disabled or unavailable tool.
- Tool execution failed: inspect the tool result in the trace.
- Invalid config file: ensure the file exports a default config object.

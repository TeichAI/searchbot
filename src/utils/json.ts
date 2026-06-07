export function safeJsonParse(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Invalid JSON: ${message}`);
  }
}

export function toJsonContent(value: unknown): string {
  return JSON.stringify(value, null, 2);
}

export function errorToObject(error: unknown, code?: string): { error: { message: string; code?: string } } {
  return {
    error: {
      message: error instanceof Error ? error.message : String(error),
      ...(code ? { code } : {})
    }
  };
}

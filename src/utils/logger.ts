export type Logger = {
  debug(...args: unknown[]): void;
  error(...args: unknown[]): void;
};

export const consoleLogger: Logger = console;

export function debugLog(enabled: boolean | undefined, ...args: unknown[]): void {
  if (enabled) {
    console.error('[searchbot]', ...args);
  }
}

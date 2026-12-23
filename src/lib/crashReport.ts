export interface CrashReport {
  message: string;
  digest?: string;
  stack?: string;
  path: string;
}

const MAX_STACK = 4000;

/** Sends a crash of the page to the app's own server, which writes it to the log. Never throws. */
export function reportCrash(error: unknown): void {
  try {
    const { digest } = (error ?? {}) as { digest?: unknown };
    const report: CrashReport = {
      message: error instanceof Error ? error.message : String(error),
      digest: typeof digest === 'string' ? digest : undefined,
      stack: error instanceof Error ? error.stack?.slice(0, MAX_STACK) : undefined,
      path: window.location.pathname,
    };
    void fetch('/api/crash', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(report),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // A report that cannot be sent must not break the error page.
  }
}

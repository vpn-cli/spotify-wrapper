const MAX_MESSAGE = 500;
const MAX_STACK = 4000;

export interface CrashEntry {
  source: 'server' | 'browser';
  message: string;
  digest?: string;
  stack?: string;
  path?: string;
  method?: string;
  route?: string;
}

/**
 * Writes one crash as one line of JSON, so the host's log search can find it by `"event":"crash"`.
 * The path goes in without its query: a login's query holds a code.
 */
export function logCrash({ message, stack, path, ...entry }: CrashEntry): void {
  console.error(
    JSON.stringify({
      event: 'crash',
      time: new Date().toISOString(),
      ...entry,
      path: path?.split('?')[0].slice(0, MAX_MESSAGE),
      message: message.slice(0, MAX_MESSAGE),
      stack: stack?.slice(0, MAX_STACK),
    })
  );
}

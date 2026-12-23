import type { Instrumentation } from 'next';
import { logCrash } from '@/lib/server/crashLog';

/** Next.js calls this for every error that a page or a route on the server does not catch. */
export const onRequestError: Instrumentation.onRequestError = (error, request, context) => {
  const { digest } = (error ?? {}) as { digest?: unknown };
  logCrash({
    source: 'server',
    message: error instanceof Error ? error.message : String(error),
    digest: typeof digest === 'string' ? digest : undefined,
    stack: error instanceof Error ? error.stack : undefined,
    path: request.path,
    method: request.method,
    route: context.routePath,
  });
};

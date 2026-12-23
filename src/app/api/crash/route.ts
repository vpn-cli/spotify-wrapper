import { NextRequest, NextResponse } from 'next/server';
import { logCrash } from '@/lib/server/crashLog';

const MAX_BODY_LENGTH = 10_000;
const MAX_REPORTS_PER_MINUTE = 30;
let minuteStart = 0;
let reportsThisMinute = 0;

/** Takes a crash report from the app's own error page. The limits keep strangers from filling the log. */
export async function POST(request: NextRequest) {
  if (request.headers.get('sec-fetch-site') !== 'same-origin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const now = Date.now();
  if (now - minuteStart > 60_000) {
    minuteStart = now;
    reportsThisMinute = 0;
  }
  if (++reportsThisMinute > MAX_REPORTS_PER_MINUTE) {
    return NextResponse.json({ error: 'Too many reports' }, { status: 429 });
  }

  const body = await request.text();
  if (body.length > MAX_BODY_LENGTH) {
    return NextResponse.json({ error: 'Report too long' }, { status: 413 });
  }

  let report: Record<string, unknown> | null = null;
  try {
    report = JSON.parse(body);
  } catch {
    // handled below
  }
  if (typeof report?.message !== 'string') {
    return NextResponse.json({ error: 'Invalid report' }, { status: 400 });
  }

  const text = (value: unknown) => (typeof value === 'string' ? value : undefined);
  logCrash({
    source: 'browser',
    message: report.message,
    digest: text(report.digest),
    stack: text(report.stack),
    path: text(report.path),
  });
  return new NextResponse(null, { status: 204 });
}

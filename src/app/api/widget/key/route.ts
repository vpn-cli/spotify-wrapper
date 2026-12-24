import { NextResponse } from 'next/server';
import { personOfPage, refuse } from '../person';
import { dropWidgetKey, makeWidgetKey } from '../store';

/** A new key for the person's iPhone widget. It shows once. The key before it stops. */
export async function POST(request: Request) {
  const person = await personOfPage(request, 'key');
  if ('refusal' in person) return person.refusal;
  try {
    return NextResponse.json({ key: await makeWidgetKey(person.userId) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[Widget] No key was made:', error);
    return refuse(503, 'Widgets are not available');
  }
}

/** Turns the widget off. */
export async function DELETE(request: Request) {
  const person = await personOfPage(request, 'key');
  if ('refusal' in person) return person.refusal;
  try {
    await dropWidgetKey(person.userId);
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    console.error('[Widget] The key was not taken back:', error);
    return refuse(503, 'Widgets are not available');
  }
}

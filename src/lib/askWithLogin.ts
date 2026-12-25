import { getFreshToken } from './spotifyClient';

/** Asks this app's server. When the login has just run out, it renews the login and asks once more. */
export async function askWithLogin(ask: () => Promise<Response>): Promise<Response> {
  const answer = await ask();
  return answer.status === 401 && (await getFreshToken({ silent: true })) ? ask() : answer;
}

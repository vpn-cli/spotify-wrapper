import { setupServer } from 'msw/node';
import { handlers } from './handlers';

/** Answers for api.spotify.com and accounts.spotify.com in the unit tests. The app itself does not load it. */
export const server = setupServer(...handlers);

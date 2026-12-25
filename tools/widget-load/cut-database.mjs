/* Loaded into the site by load.mjs: the database takes each question and never answers, as in a network partition. */
const real = globalThis.fetch;
globalThis.fetch = (address, options) => {
  if (!String(address?.url ?? address).startsWith('https://api.load.invalid/')) return real(address, options);
  console.log('[Load] A question for the database');
  return new Promise((_, reject) => options?.signal?.addEventListener('abort', () => reject(options.signal.reason)));
};

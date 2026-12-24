// Runs in the page before its own code: punkrose sees an installed app. The list holds the buttons to press, one after the other.
Object.defineProperty(navigator, 'standalone', { get: () => true });
(async () => {
  const pause = (ms) => new Promise((done) => setTimeout(done, ms));
  const seen = (selector) => [...document.querySelectorAll(selector)].find((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden');
  for (const selector of __STEPS__) {
    while (document.documentElement?.dataset.hydrated !== 'true' || !seen(selector)) await pause(200);
    await pause(2500);
    seen(selector).click();
  }
})();

import fs from 'node:fs';
import path from 'node:path';
import { KEEP_INSTALL_PROMPT_SCRIPT } from './earlyInstallPrompt';

/**
 * The wink frame is optional (MOTION_PLAN Phase 8e, task 3). It plays only when this file is there:
 * the same size and place as the launch image. Without it the image makes a small bounce.
 */
const WINK_PATH = '/splash/kitty-wink.png';
const hasWink = fs.existsSync(path.join(process.cwd(), 'public', 'splash', 'kitty-wink.png'));

/**
 * The overlay shows only in the installed app (where Android drew its own splash first), and once
 * for each start of the app: sessionStorage lasts as long as the app window. In a browser tab nothing
 * shows, and the image is never requested.
 *
 * The CSS fade starts at the first paint. On a slow start the first paint can come late, so the
 * script also takes the overlay away 1 s after the load event. The overlay is thus gone 1.2 s after
 * load at the latest, whatever the frame clock did.
 */
const LAUNCH_SCRIPT =
  "(function(){try{var d=document.documentElement;" +
  "var installed=(window.matchMedia&&window.matchMedia('(display-mode: standalone)').matches)||window.navigator.standalone===true;" +
  "if(!installed||sessionStorage.getItem('mw-launched'))return;" +
  "sessionStorage.setItem('mw-launched','1');" +
  "d.setAttribute('data-launch','1');" +
  "var off=function(){setTimeout(function(){d.removeAttribute('data-launch')},1000)};" +
  "if(document.readyState==='complete')off();else window.addEventListener('load',off);" +
  "}catch(e){}})();";

/**
 * Goes in <head>. It also keeps Chrome's install offer, which can come before the app's code has loaded.
 * An inline script runs while the browser reads the HTML, so `data-launch` is on
 * <html> before the first paint (Next guide "How to prevent flash before hydration").
 */
export function LaunchScript() {
  return (
    <>
      {/* The name under the icon on an iPhone. Without it, Safari offers the long page title. */}
      <meta name="apple-mobile-web-app-title" content="punkrose" />
      <script dangerouslySetInnerHTML={{ __html: LAUNCH_SCRIPT + KEEP_INSTALL_PROMPT_SCRIPT }} />
    </>
  );
}

/**
 * PR-2, part 2: the app-drawn launch overlay. It has the manifest background color and the app icon
 * in the middle, so it takes over from Android's splash. It lies over the first content (which is in
 * the page already), takes no input, and CSS fades it out in 0.85 s, with no React state. Under
 * reduced motion it does not show. Styles: `.mw-launch` in globals.css.
 */
export function LaunchOverlay() {
  return (
    <div id="mw-launch" className="mw-launch" data-wink={hasWink ? '' : undefined} aria-hidden="true">
      <span className="mw-launch-image" />
      {hasWink && <span className="mw-launch-image mw-launch-wink" style={{ backgroundImage: `url(${WINK_PATH})` }} />}
    </div>
  );
}

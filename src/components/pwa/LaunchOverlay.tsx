import { CUSHION_PATH } from '@/components/music/CushionShape';
import { KEEP_INSTALL_PROMPT_SCRIPT } from './earlyInstallPrompt';

/** The show needs this long. An app that is ready sooner waits for it; after that nothing waits. */
const SHOW_MS = 800;
/** Kitty flies to her place in the header, and the overlay fades. */
const LEAVE_MS = 460;
/** Whatever went wrong, the overlay leaves this long after the load event: gone within 5 s, with the fade. */
const LATEST_MS = 4500;

/**
 * The overlay shows only in the installed app (where Android drew its own splash first), and once
 * for each start of the app: sessionStorage lasts as long as the app window. In a browser tab nothing
 * shows, and the image is never requested.
 *
 * The page under it is clear until the app's code runs. So the overlay stays until then (HydrationMarker
 * sets data-hydrated), and no empty page shows between the two.
 */
const LAUNCH_SCRIPT =
  "(function(){try{var d=document.documentElement;" +
  "var installed=(window.matchMedia&&window.matchMedia('(display-mode: standalone)').matches)||window.navigator.standalone===true;" +
  "if(!installed||sessionStorage.getItem('mw-launched'))return;" +
  "sessionStorage.setItem('mw-launched','1');" +
  "d.setAttribute('data-launch','1');" +
  "var shown=false,left=false;" +
  `var leave=function(){if(left)return;left=true;d.setAttribute('data-launch','out');setTimeout(function(){d.removeAttribute('data-launch')},${LEAVE_MS})};` +
  "var look=function(){if(shown&&d.getAttribute('data-hydrated')){watch.disconnect();leave()}};" +
  "var watch=new MutationObserver(look);watch.observe(d,{attributes:true,attributeFilter:['data-hydrated']});" +
  `setTimeout(function(){shown=true;look()},${SHOW_MS});` +
  `var latest=function(){setTimeout(leave,${LATEST_MS})};` +
  "if(document.readyState==='complete')latest();else window.addEventListener('load',latest);" +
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
 * PR-2, part 2: the app-drawn launch overlay. It starts as Android's splash: the manifest background
 * color with the app icon in the middle. Then the icon becomes a paper sticker, a record slides out
 * behind it and turns while the app loads, and at the end Kitty flies to her place in the header.
 * It takes no input and has no React state. Under reduced motion it does not show.
 */
export function LaunchOverlay() {
  return (
    <div id="mw-launch" className="mw-launch" aria-hidden="true">
      <span className="mw-launch-stage">
        <span className="mw-launch-slide">
          <span className="mw-launch-record"><span className="mw-queue-record" /></span>
          <svg className="mw-launch-paper" viewBox="0 0 1 1">
            <path d={CUSHION_PATH} className="mw-launch-lip" />
            <path d={CUSHION_PATH} className="mw-launch-ring" />
            <path d={CUSHION_PATH} fill="var(--color-paper)" />
          </svg>
          <span className="mw-launch-image" />
          <span className="mw-launch-name"><span className="mw-tape">punkrose</span></span>
        </span>
      </span>
    </div>
  );
}

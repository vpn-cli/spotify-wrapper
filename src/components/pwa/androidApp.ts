"use client";

/** punkrose for Android, from `android/`. The site names this app in `public/.well-known/assetlinks.json`. */
export const ANDROID_PACKAGE = "fm.punkrose.app";
export const ANDROID_APP = "/widget/punkrose.apk";

const IS_IN_APP = "punkrose_android_app";

/**
 * True in the Android app: Chrome shows this site there and names the app as the referrer of the first page.
 * A login goes through Spotify and loses that name, so the tab remembers it.
 */
export function isInAndroidApp(): boolean {
  if (typeof document === "undefined") return false;
  const isFirstPage = document.referrer.startsWith(`android-app://${ANDROID_PACKAGE}`);
  try {
    if (isFirstPage) window.sessionStorage.setItem(IS_IN_APP, "1");
    return isFirstPage || window.sessionStorage.getItem(IS_IN_APP) === "1";
  } catch {
    return isFirstPage;
  }
}
// The first page is often the login, and nothing there asks.
isInAndroidApp();

"use client";

import React from "react";
import { ArrowDownIcon } from "@/components/music/icons";
import { isInAndroidApp } from "./androidApp";
import { openWidgetGuide, widgetPhoneOf } from "./widgetSetup";
import "./install.css";

/** "iPhone widget" (also on an iPad) or "Android widget" in the More drawer. On Android the widget comes with the app. */
export function WidgetRow({ onStart }: { onStart: () => void }) {
  const phone = widgetPhoneOf(navigator.userAgent, navigator.maxTouchPoints);
  if (!phone || (phone === "android" && !isInAndroidApp())) return null;
  return (
    <button
      type="button"
      className="mw-setting-row mw-setting-press"
      data-haptic="tap"
      onClick={() => {
        onStart();
        openWidgetGuide();
      }}
    >
      <span className="mw-setting-buzz" data-on="true" aria-hidden="true">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3.5" y="6" width="17" height="12" rx="3.4" />
          <circle cx="9" cy="12" r="2.6" />
          <path d="M14.5 10.5h3M14.5 13.5h2" />
        </svg>
      </span>
      <span className="mw-setting-words">
        <span className="mw-setting-name">{phone === "android" ? "Android widget" : "iPhone widget"}</span>
        <span className="mw-setting-note">Your song on the Home Screen</span>
      </span>
      <span className="mw-install-badge mw-widget-go" aria-hidden="true">
        <ArrowDownIcon size={16} />
      </span>
    </button>
  );
}

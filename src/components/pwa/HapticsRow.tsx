"use client";

import React from "react";
import { canVibrate, haptic, isHapticsOn, setHapticsOn } from "@/lib/haptics";
import "./install.css";

/** A computer's browser has the vibration function too, but nothing that can vibrate. */
function isVibratingDevice(): boolean {
  return canVibrate() && window.matchMedia?.("(any-pointer: coarse)").matches === true;
}

/** The "Vibration" switch in the phone's More drawer. */
export function HapticsRow() {
  const [isOn, setIsOn] = React.useState(isHapticsOn);
  // The drawn phone shakes when the switch goes on, not each time that the drawer opens.
  const [wasSwitched, setWasSwitched] = React.useState(false);
  if (!isVibratingDevice()) return null;
  return (
    <label className="mw-setting-row">
      <span className="mw-setting-buzz" data-on={isOn} data-shake={isOn && wasSwitched} aria-hidden="true">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect className="mw-buzz-phone" x="7.5" y="4" width="9" height="16" rx="2.4" />
          <path className="mw-buzz-wave" d="M4 9.5v5" />
          <path className="mw-buzz-wave" d="M20 9.5v5" />
        </svg>
      </span>
      <span className="mw-setting-words">
        <span className="mw-setting-name">Vibration</span>
        <span className="mw-setting-note">A small buzz when you tap</span>
      </span>
      <input
        type="checkbox"
        role="switch"
        className="mw-switch"
        data-haptic="none"
        checked={isOn}
        onChange={(event) => {
          const next = event.target.checked;
          setHapticsOn(next);
          setIsOn(next);
          setWasSwitched(true);
          if (next) haptic("success");
        }}
      />
    </label>
  );
}

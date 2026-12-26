/* eslint-disable @next/next/no-img-element */
"use client";

import React from "react";
import { ArrowDownIcon } from "@/components/music/icons";
import { hasAndroidApp, installApp, useInstallState } from "./installStore";
import "./install.css";

export interface InstallRowProps {
  /** Runs before the prompt or the steps show: the drawer that holds this row closes. */
  onStart: () => void;
}

/** "Install punkrose" in the phone's More drawer, with the app icon it puts on the home screen. */
export function InstallRow({ onStart }: InstallRowProps) {
  const { isInstalled } = useInstallState();
  if (isInstalled) return null;
  return (
    <button
      type="button"
      className="mw-setting-row mw-setting-press"
      data-haptic="tap"
      onClick={() => {
        onStart();
        void installApp();
      }}
    >
      <img src="/icons/app/icon-192.png" alt="" width={40} height={40} className="mw-install-icon" />
      <span className="mw-setting-words">
        <span className="mw-setting-name">Install punkrose</span>
        <span className="mw-setting-note">{hasAndroidApp() ? "One app, with a Home Screen widget" : "Its own icon, full screen"}</span>
      </span>
      <span className="mw-install-badge mw-install-arrow" aria-hidden="true">
        <ArrowDownIcon size={16} />
      </span>
    </button>
  );
}

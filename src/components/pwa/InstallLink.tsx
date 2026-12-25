"use client";

import React from "react";
import { ArrowDownIcon } from "@/components/music/icons";
import { installApp, useInstallState } from "./installStore";
import "./install.css";

/** The quiet link on the start screen. */
export function InstallLink() {
  const { isInstalled } = useInstallState();
  if (isInstalled) return null;
  return (
    <button type="button" className="mw-install-link" onClick={() => void installApp()}>
      <span className="mw-install-arrow" aria-hidden="true">
        <ArrowDownIcon size={15} />
      </span>
      Install punkrose
    </button>
  );
}

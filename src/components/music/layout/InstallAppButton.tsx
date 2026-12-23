"use client";

import React from "react";
import { installApp, useInstallState } from "@/components/pwa/installStore";
import { ArrowDownIcon } from "../icons";
import "@/components/pwa/install.css";

/** The top bar button on a computer. Phones have the same offer as a row in the More drawer. */
export const InstallAppButton = React.memo(function InstallAppButton() {
  const { isInstalled } = useInstallState();
  if (isInstalled) return null;

  return (
    <button
      type="button"
      onClick={() => void installApp()}
      className="mw-install-top mw-frame-press hidden lg:flex items-center gap-1.5 px-3 min-h-[32px] rounded-full bg-[var(--color-paper)] font-pixel text-caption font-bold text-[var(--color-dark)] whitespace-nowrap"
      title="Install punkrose on this computer"
    >
      <span className="mw-install-arrow text-[var(--color-vibrant)]" aria-hidden="true">
        <ArrowDownIcon size={14} />
      </span>
      Install app
    </button>
  );
});

InstallAppButton.displayName = "InstallAppButton";

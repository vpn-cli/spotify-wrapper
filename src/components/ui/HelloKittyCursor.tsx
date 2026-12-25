"use client";

import dynamic from "next/dynamic";
import { useCursor } from "@/context/CursorContext";

// Only a computer with a mouse needs this code: a phone does not download it.
const HelloKittyCursorInner = dynamic(() => import("./HelloKittyCursorInner"), { ssr: false });

export default function HelloKittyCursor() {
  const { cursorMode: contextMode, programmaticMode, isFinePointer } = useCursor();
  const activeMode = programmaticMode || contextMode;

  if (!isFinePointer || activeMode === "hidden") return null;

  return <HelloKittyCursorInner activeMode={activeMode} />;
}

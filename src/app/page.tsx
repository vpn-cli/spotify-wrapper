"use client";

import React from "react";
import { preload } from "react-dom";
import MusicWorld from "@/components/music/MusicWorld";
import { HERO_FIRST_SLIDE } from "@/config/heroFirstSlide";

export default function HomePage() {
  // The Home hero's first slide is Home's largest paint. This puts <link rel="preload"> in the
  // page's first HTML, so the slide downloads while the app's JavaScript loads.
  preload(HERO_FIRST_SLIDE.src, { as: "image", fetchPriority: "high" });
  return <MusicWorld />;
}

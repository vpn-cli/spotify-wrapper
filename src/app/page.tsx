"use client";

import React from "react";
import SpotifyPlayerUI from "@/components/music/SpotifyPlayerUI";
import { WidgetPlayer } from "@/components/music/widget/WidgetPlayer";
import { useMusicView } from "@/components/music/hooks/useMusicView";

export default function HomePage() {
  const { isWidgetView } = useMusicView();
  return isWidgetView ? <WidgetPlayer /> : <SpotifyPlayerUI />;
}

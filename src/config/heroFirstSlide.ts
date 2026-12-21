import { slideshowSlides, type SlideItem } from "./slideshow";

/**
 * The Home hero always opens on this slide; the others follow in a random order (Vipin, 21 Dec).
 * A fixed first slide lets the page preload it: it is the largest paint on Home. It is the first
 * still slide in the generated config (slideshow.ts), so reorder the config to change it.
 */
export const HERO_FIRST_SLIDE: SlideItem =
  slideshowSlides.find((slide) => !slide.animated) ?? slideshowSlides[0];

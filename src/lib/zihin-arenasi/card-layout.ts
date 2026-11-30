export const ARENA_CARD_BASE_FONT_PX = 18;
export const ARENA_CARD_MIN_FONT_PX = 15;
const CARD_SAFE_PADDING_PX = 48;

export type ArenaCardLayout = { fontSize: number; width: number; textWidth: number; padding: number };

/** Fits measured Phaser text into a readable card, in world units for the current camera zoom. */
export function layoutArenaCard(measuredWidth: number, zoom: number, viewportWidth: number): ArenaCardLayout {
  const scale = Number.isFinite(zoom) && zoom > 0 ? zoom : 1;
  const viewWidth = Number.isFinite(viewportWidth) && viewportWidth > 0 ? viewportWidth : 800;
  const measuredPixels = Math.max(0, Number.isFinite(measuredWidth) ? measuredWidth * scale : 0);
  const maxCardPixels = viewWidth <= 520
    ? Math.min(264, Math.max(184, viewWidth * 0.74))
    : Math.min(300, Math.max(216, viewWidth * 0.34));
  const availablePixels = Math.max(112, maxCardPixels - CARD_SAFE_PADDING_PX);
  const ratio = measuredPixels > availablePixels
    ? Math.max(ARENA_CARD_MIN_FONT_PX / ARENA_CARD_BASE_FONT_PX, availablePixels / measuredPixels)
    : 1;
  const fontPixels = ARENA_CARD_BASE_FONT_PX * ratio;
  const textPixels = measuredPixels * ratio;
  const padding = CARD_SAFE_PADDING_PX / scale;
  const textWidth = textPixels / scale;
  return {
    fontSize: fontPixels / scale,
    width: Math.max(104, Math.ceil(textPixels + CARD_SAFE_PADDING_PX) / scale),
    textWidth,
    padding,
  };
}

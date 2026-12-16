/** Pantallas de iPhone (en puntos y densidad) para las imágenes de arranque. */
export const SPLASH_SIZES = [
  { w: 440, h: 956, dpr: 3 }, // 16 Pro Max
  { w: 402, h: 874, dpr: 3 }, // 16 Pro
  { w: 430, h: 932, dpr: 3 }, // 14 Pro Max, 15/16 Plus y Pro Max
  { w: 393, h: 852, dpr: 3 }, // 14 Pro, 15, 16
  { w: 428, h: 926, dpr: 3 }, // 12/13 Pro Max, 14 Plus
  { w: 390, h: 844, dpr: 3 }, // 12, 13, 14
  { w: 375, h: 812, dpr: 3 }, // X, XS, 11 Pro, 12/13 mini
  { w: 414, h: 896, dpr: 3 }, // XS Max, 11 Pro Max
  { w: 414, h: 896, dpr: 2 }, // XR, 11
  { w: 375, h: 667, dpr: 2 }, // 8, SE 2 y 3
] as const;

export function splashImages() {
  return SPLASH_SIZES.flatMap(({ w, h, dpr }) =>
    (["light", "dark"] as const).map((t) => ({
      url: `/splash?w=${w * dpr}&h=${h * dpr}&t=${t}&v=pila`,
      media: `(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${dpr}) and (orientation: portrait) and (prefers-color-scheme: ${t})`,
    })),
  );
}

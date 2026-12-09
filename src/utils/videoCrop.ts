export const LETTERBOX_LUMA_THRESHOLD = 28;
export const CINEMASCOPE_ASPECT = 2.39;

export interface LetterboxCrop {
  top: number;
  bottom: number;
}

export function detectLetterboxFromPixels(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  lumaThreshold = LETTERBOX_LUMA_THRESHOLD,
): LetterboxCrop | null {
  if (width <= 0 || height <= 0) return null;

  const isDarkRow = (row: number): boolean => {
    for (let x = 0; x < width; x++) {
      const idx = (row * width + x) * 4;
      const luma = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      if (luma > lumaThreshold) return false;
    }
    return true;
  };

  let top = 0;
  while (top < height && isDarkRow(top)) top++;
  if (top >= height / 2) return null;

  let bottom = 0;
  while (bottom < height && isDarkRow(height - 1 - bottom)) bottom++;
  if (bottom >= height / 2) return null;

  return {
    top: top / height,
    bottom: bottom / height,
  };
}

export function fallbackAspectLetterboxCrop(
  videoWidth: number,
  videoHeight: number,
): LetterboxCrop {
  if (!videoWidth || !videoHeight) return { top: 0, bottom: 0 };
  const aspect = videoWidth / videoHeight;
  if (aspect < 1.3 || aspect >= CINEMASCOPE_ASPECT) {
    return { top: 0, bottom: 0 };
  }
  const bar = (1 - aspect / CINEMASCOPE_ASPECT) / 2;
  return { top: bar, bottom: bar };
}

export function computeLetterboxTransform(
  crop: LetterboxCrop | null,
  videoWidth: number,
  videoHeight: number,
  boxWidth: number,
  boxHeight: number,
): string | undefined {
  if (!crop || !videoWidth || !videoHeight || !boxWidth || !boxHeight) return undefined;
  if (!crop.top && !crop.bottom) return undefined;
  const coverScale = Math.max(boxWidth / videoWidth, boxHeight / videoHeight);
  const renderedH = videoHeight * coverScale;
  const activeH = renderedH * (1 - crop.top - crop.bottom);
  if (activeH <= 0) return undefined;
  const zoom = Math.max(1, boxHeight / activeH) * 1.01;
  const offsetY = (-zoom * renderedH * (crop.top - crop.bottom)) / 2;
  return `translateY(${offsetY}px) scale(${zoom})`;
}

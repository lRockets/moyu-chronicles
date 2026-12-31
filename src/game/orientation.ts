import type React from 'react';

export type OrientationMode = 'auto' | 'soft_landscape' | 'portrait';
export type SoftRotation = 90 | -90;
export type StageRotation = 0 | 90 | -90;

export interface OrientationPrefs {
  mode: OrientationMode;
  softRotation: SoftRotation;
}

export interface ViewportMetrics {
  rawW: number;
  rawH: number;
  w: number;
  h: number;
  rotation: StageRotation;
  isSoftRotated: boolean;
  isMobile: boolean;
  isPortraitPhone: boolean;
  isPortraitPlay: boolean;
  showRotatePrompt: boolean;
  zoom: number;
}

const PREFS_KEY = 'moyu_orientation_prefs_v1';

export function loadOrientationPrefs(): OrientationPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { mode: 'auto', softRotation: 90 };
    const parsed = JSON.parse(raw) as Partial<OrientationPrefs>;
    const mode: OrientationMode =
      parsed.mode === 'soft_landscape' || parsed.mode === 'portrait' || parsed.mode === 'auto'
        ? parsed.mode
        : 'auto';
    const softRotation: SoftRotation = parsed.softRotation === -90 ? -90 : 90;
    return { mode, softRotation };
  } catch {
    return { mode: 'auto', softRotation: 90 };
  }
}

export function saveOrientationPrefs(prefs: OrientationPrefs) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage quota errors
  }
}

export function detectViewportMetrics(
  rawW: number,
  rawH: number,
  hasTouch: boolean,
  mode: OrientationMode,
  softRotation: SoftRotation
): ViewportMetrics {
  const isPortraitPhone = rawH > rawW && rawW < 768;
  const isSoftRotated = isPortraitPhone && mode === 'soft_landscape';
  const rotation: StageRotation = isSoftRotated ? softRotation : 0;

  const w = isSoftRotated ? rawH : rawW;
  const h = isSoftRotated ? rawW : rawH;
  const isPortraitPlay = isPortraitPhone && !isSoftRotated;
  const isMobile = isSoftRotated || isPortraitPhone || h <= 560 || (hasTouch && w <= 1024);
  const showRotatePrompt = isPortraitPhone && mode === 'auto';

  const zoom = isPortraitPlay
    ? rawW <= 390
      ? 0.62
      : 0.68
    : h <= 520
    ? 0.78
    : h <= 640
    ? 0.88
    : 1.0;

  return {
    rawW,
    rawH,
    w,
    h,
    rotation,
    isSoftRotated,
    isMobile,
    isPortraitPhone,
    isPortraitPlay,
    showRotatePrompt,
    zoom,
  };
}

/**
 * Converts physical viewport PointerEvent coordinates (clientX, clientY)
 * into an element's unrotated logical local coordinates (0..width, 0..height),
 * matching CSS `transform: rotate(90deg)` or `rotate(-90deg)` on an ancestor stage.
 */
export function toStageLocal(
  clientX: number,
  clientY: number,
  rect: Pick<DOMRectReadOnly, 'left' | 'top' | 'right' | 'bottom' | 'width' | 'height'>,
  rotation: StageRotation
): { x: number; y: number; width: number; height: number } {
  if (rotation === 90) {
    return {
      x: clientY - rect.top,
      y: rect.right - clientX,
      width: rect.height,
      height: rect.width,
    };
  }
  if (rotation === -90) {
    return {
      x: rect.bottom - clientY,
      y: clientX - rect.left,
      width: rect.height,
      height: rect.width,
    };
  }
  return {
    x: clientX - rect.left,
    y: clientY - rect.top,
    width: rect.width,
    height: rect.height,
  };
}

/**
 * Converts a physical viewport pointer delta (rawDx, rawDy) into the logical
 * stage delta vector so virtual joystick and skill aim drags align with the visual screen.
 */
export function toStageDelta(
  rawDx: number,
  rawDy: number,
  rotation: StageRotation
): { dx: number; dy: number } {
  if (rotation === 90) {
    return { dx: rawDy, dy: -rawDx };
  }
  if (rotation === -90) {
    return { dx: -rawDy, dy: rawDx };
  }
  return { dx: rawDx, dy: rawDy };
}

export function getStageContainerStyle(vp: ViewportMetrics): React.CSSProperties {
  const vars: Record<string, string> = {
    '--stage-w': `${vp.w}px`,
    '--stage-h': `${vp.h}px`,
  };

  if (vp.rotation === 90) {
    vars['--safe-top'] = 'env(safe-area-inset-right, 0px)';
    vars['--safe-right'] = 'env(safe-area-inset-bottom, 0px)';
    vars['--safe-bottom'] = 'env(safe-area-inset-left, 0px)';
    vars['--safe-left'] = 'env(safe-area-inset-top, 0px)';
  } else if (vp.rotation === -90) {
    vars['--safe-top'] = 'env(safe-area-inset-left, 0px)';
    vars['--safe-right'] = 'env(safe-area-inset-top, 0px)';
    vars['--safe-bottom'] = 'env(safe-area-inset-right, 0px)';
    vars['--safe-left'] = 'env(safe-area-inset-bottom, 0px)';
  } else {
    vars['--safe-top'] = 'env(safe-area-inset-top, 0px)';
    vars['--safe-right'] = 'env(safe-area-inset-right, 0px)';
    vars['--safe-bottom'] = 'env(safe-area-inset-bottom, 0px)';
    vars['--safe-left'] = 'env(safe-area-inset-left, 0px)';
  }

  if (vp.isSoftRotated) {
    return {
      ...vars,
      position: 'absolute',
      top: '50%',
      left: '50%',
      width: `${vp.w}px`,
      height: `${vp.h}px`,
      transform: `translate(-50%, -50%) rotate(${vp.rotation}deg)`,
      transformOrigin: 'center center',
      overflow: 'hidden',
      background: '#08060a',
    } as React.CSSProperties;
  }

  return {
    ...vars,
    position: 'relative',
    width: `${vp.w}px`,
    height: `${vp.h}px`,
    overflow: 'hidden',
    background: '#08060a',
  } as React.CSSProperties;
}

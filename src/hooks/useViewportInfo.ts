import { useEffect, useState } from 'react';
import { detectMobileViewport } from '../game/engine/graphicsConfig';

export interface ViewportInfo {
  width: number;
  height: number;
  aspect: number;
  isPortrait: boolean;
  isMobile: boolean;
}

function readViewportInfo(): ViewportInfo {
  if (typeof window === 'undefined') {
    return {
      width: 1440,
      height: 900,
      aspect: 1440 / 900,
      isPortrait: false,
      isMobile: false,
    };
  }
  const width = window.innerWidth;
  const height = window.innerHeight;
  const coarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  return {
    width,
    height,
    aspect: height > 0 ? width / height : 1,
    isPortrait: height > width,
    isMobile: detectMobileViewport(width, coarsePointer),
  };
}

export function useViewportInfo(): ViewportInfo {
  const [info, setInfo] = useState<ViewportInfo>(readViewportInfo);

  useEffect(() => {
    const update = () => setInfo(readViewportInfo());
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);

  return info;
}

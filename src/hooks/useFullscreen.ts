import { useCallback, useEffect, useState } from 'react';

export function useFullscreen() {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isSupported, setIsSupported] = useState(false);

  useEffect(() => {
    setIsSupported(Boolean(document.fullscreenEnabled && document.documentElement.requestFullscreen));

    const handleChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };

    document.addEventListener('fullscreenchange', handleChange);
    handleChange();
    return () => document.removeEventListener('fullscreenchange', handleChange);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    try {
      const orientation = screen.orientation as
        | (ScreenOrientation & { lock?: (o: string) => Promise<void>; unlock?: () => void })
        | undefined;
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen?.();
        if (orientation && typeof orientation.lock === 'function') {
          orientation.lock('landscape').catch(() => {});
        }
      } else {
        if (orientation && typeof orientation.unlock === 'function') {
          try {
            orientation.unlock();
          } catch {
            // Ignore unsupported unlock calls
          }
        }
        await document.exitFullscreen?.();
      }
    } catch {
      // Fullscreen may be blocked inside embedded frames; fail quietly.
    }
  }, []);

  return { isFullscreen, isSupported, toggleFullscreen };
}

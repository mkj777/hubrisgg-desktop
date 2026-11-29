import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
} from "react";
import { cn } from "../lib/utils";

interface GameIconProps extends Omit<ComponentProps<"img">, "src"> {
  src: string | undefined | null;
  alt: string;
  iconClassName?: string;
  retryOnError?: boolean;
  /** Pulse over the box until the image loads; off for see-through frames. */
  placeholder?: boolean;
}

const ICON_RETRY_BASE_DELAY_MS = 700;
const ICON_RETRY_MAX_DELAY_MS = 8_000;

const retryDelay = (attempt: number) =>
  Math.min(
    ICON_RETRY_BASE_DELAY_MS * 2 ** Math.min(attempt, 4),
    ICON_RETRY_MAX_DELAY_MS,
  );

/**
 * Image with a placeholder while loading and exponential retry on error.
 * A plain img (no framer-motion): the fade-in is a CSS transition, images
 * load lazily and decode off the main thread, and a retry remounts the same
 * URL instead of appending a cache-busting query.
 */
export function GameIcon({
  src,
  alt,
  className,
  iconClassName,
  onLoad,
  onError,
  retryOnError = true,
  placeholder = true,
  loading = "lazy",
  decoding = "async",
  ...props
}: GameIconProps) {
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [retryState, setRetryState] = useState<{
    src: string | null;
    attempt: number;
  }>({ src: null, attempt: 0 });
  const retryTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isLoaded = Boolean(src && loadedSrc === src);
  const retryAttempt = src && retryState.src === src ? retryState.attempt : 0;

  const markLoaded = useCallback(() => {
    if (!src) return;

    if (retryTimeoutRef.current) {
      clearTimeout(retryTimeoutRef.current);
      retryTimeoutRef.current = null;
    }

    setLoadedSrc(src);
  }, [src]);

  const handleImgRef = useCallback(
    (element: HTMLImageElement | null) => {
      if (!element || !src) return;
      if (element.complete && element.naturalWidth > 0) markLoaded();
    },
    [markLoaded, src],
  );

  useEffect(() => {
    return () => {
      if (retryTimeoutRef.current) {
        clearTimeout(retryTimeoutRef.current);
        retryTimeoutRef.current = null;
      }
    };
  }, [src]);

  return (
    <div className={cn("relative overflow-hidden bg-muted/10 shrink-0", className)}>
      {placeholder && !isLoaded && src && (
        <div className="absolute inset-0 bg-muted/20 animate-pulse" />
      )}
      {src && (
        <img
          // A new key per attempt remounts the element, which re-requests
          // the same URL after a failed load.
          key={`${src}#${retryAttempt}`}
          alt={alt}
          src={src}
          loading={loading}
          decoding={decoding}
          ref={handleImgRef}
          onLoad={(e) => {
            markLoaded();
            onLoad?.(e);
          }}
          onError={(e) => {
            setLoadedSrc((current) => (current === src ? null : current));
            onError?.(e);

            if (!retryOnError || retryTimeoutRef.current) return;

            retryTimeoutRef.current = setTimeout(() => {
              retryTimeoutRef.current = null;
              setRetryState((current) =>
                current.src === src
                  ? { src, attempt: current.attempt + 1 }
                  : { src, attempt: 1 },
              );
            }, retryDelay(retryAttempt));
          }}
          className={cn(
            "block h-full w-full object-cover transition-opacity duration-300 ease-out",
            isLoaded ? "opacity-100" : "opacity-0",
            iconClassName,
          )}
          {...props}
        />
      )}
    </div>
  );
}

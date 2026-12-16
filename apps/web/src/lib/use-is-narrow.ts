import { useSyncExternalStore } from "react";

const NARROW_QUERY = "(max-width: 767px)";

/** Whether the screen is narrow (below Tailwind's `md`), following resizes. */
export function useIsNarrow(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const media = window.matchMedia(NARROW_QUERY);

      media.addEventListener("change", onChange);

      return () => media.removeEventListener("change", onChange);
    },
    () => window.matchMedia(NARROW_QUERY).matches,
  );
}

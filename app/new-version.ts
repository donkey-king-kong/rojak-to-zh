import { useEffect, useRef, useState } from "react";
import { claimReload, requestVersion } from "../lib/ui/version";

/** Switching to a tab fires both events, and quick switching needs no new check. */
const CHECK_EVERY_MS = 10_000;

/** Includes a half-typed password or word, which the app's own state doesn't hold. */
const hasTypedText = () =>
  [...document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("textarea, input:not([type=radio])")].some(
    (field) => field.value !== "",
  );

/**
 * On coming back to the tab, looks for a newer deployed version. An `idle` page
 * with nothing typed reloads by itself; otherwise returns true, to offer it.
 * An empty `version` (local dev) turns this off.
 */
export function useNewVersion(version: string, idle: boolean, reload: () => void): boolean {
  const [available, setAvailable] = useState(false);
  const latest = useRef({ idle, reload });
  useEffect(() => {
    latest.current = { idle, reload };
  });

  useEffect(() => {
    if (version === "") return;
    let live = true;
    let checkedAt = -Infinity;
    async function check() {
      if (document.visibilityState !== "visible" || Date.now() - checkedAt < CHECK_EVERY_MS) return;
      checkedAt = Date.now();
      const deployed = await requestVersion();
      if (!live || deployed === null) return;
      if (deployed === version) setAvailable(false);
      else if (latest.current.idle && !hasTypedText() && claimReload(deployed)) latest.current.reload();
      else setAvailable(true);
    }
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => {
      live = false;
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
  }, [version]);

  return available;
}

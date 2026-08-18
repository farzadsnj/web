import { useCallback, useState } from "react";

/**
 * Runs an async action while tracking a busy flag and an error message.
 * Returns the action result, or undefined when the action threw.
 */
export function useAsyncAction(action, errorMessage) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const run = useCallback(
    async (...args) => {
      setBusy(true);
      setErr("");
      try {
        return await action(...args);
      } catch {
        setErr(errorMessage);
      } finally {
        setBusy(false);
      }
    },
    [action, errorMessage],
  );

  return { busy, err, setErr, run };
}

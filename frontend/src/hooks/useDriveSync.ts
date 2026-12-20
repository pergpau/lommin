import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSnackbar } from "../components/ui/Snackbar";
import {
  applyRestore,
  assessDriveSync,
  backupErrorKind,
  loadBackup,
  type RestorePlan,
  triggerAutosave,
} from "../lib/backup";
import { isAuthFlowInFlight, isOAuthCallbackContext } from "../lib/googleDrive";

export function useDriveSync() {
  const { showSnackbar, hideSnackbar } = useSnackbar();
  const { t } = useTranslation("common");
  const inFlight = useRef(false);
  const [pendingRestore, setPendingRestoreState] = useState<RestorePlan | null>(null);
  // Mirrors pendingRestore for the callbacks, which must not change identity
  // with it: attemptSync is the visibility listener's dependency.
  const pendingRef = useRef<RestorePlan | null>(null);
  const setPendingRestore = useCallback((plan: RestorePlan | null) => {
    pendingRef.current = plan;
    setPendingRestoreState(plan);
  }, []);
  const declinedDriveVersion = useRef<number | null>(null);

  const restoreNow = useCallback(
    async (plan: RestorePlan) => {
      await applyRestore(plan, { mode: "overwrite" });
      showSnackbar(t("sync.done"), "ok");
    },
    [showSnackbar, t],
  );

  // Resolves to a restore plan that needs the user's confirmation, if any.
  const attemptSync = useCallback(async (): Promise<RestorePlan | undefined> => {
    if (isOAuthCallbackContext()) return;
    // Focus returning from an open consent popup fires visibilitychange; that
    // must not start a second renewal racing the one the user is completing.
    if (isAuthFlowInFlight()) return;
    if (inFlight.current || pendingRef.current) return;
    inFlight.current = true;

    try {
      const assessment = await assessDriveSync();

      if (assessment.action === "push") {
        void triggerAutosave();
        return;
      }
      if (assessment.action !== "pull") return;
      if (declinedDriveVersion.current === assessment.driveModifiedAt) return;

      showSnackbar(t("sync.syncing"), "info", null);
      const plan = await loadBackup("", { source: "drive" });

      if (plan.warnFewerTransactions) {
        hideSnackbar();
        return plan;
      }

      await restoreNow(plan);
    } catch (e) {
      // drive-auth: the backup module already cleared the token and fired
      // the reconnect event; the reconnect modal takes it from here.
      if (backupErrorKind(e) !== "drive-auth") {
        showSnackbar(t("sync.error"), "error");
      }
    } finally {
      inFlight.current = false;
    }
  }, [showSnackbar, hideSnackbar, t, restoreNow]);

  const confirmRestore = useCallback(async () => {
    const pending = pendingRef.current;
    if (!pending) return;
    setPendingRestore(null);
    showSnackbar(t("sync.syncing"), "info", null);
    try {
      await restoreNow(pending);
    } catch {
      showSnackbar(t("sync.error"), "error");
    }
  }, [restoreNow, showSnackbar, t, setPendingRestore]);

  const dismissRestore = useCallback(() => {
    const pending = pendingRef.current;
    if (pending) declinedDriveVersion.current = pending.backupSavedAt;
    setPendingRestore(null);
  }, [setPendingRestore]);

  useEffect(() => {
    const run = () =>
      void attemptSync().then((plan) => {
        if (plan) setPendingRestore(plan);
      });
    run();

    const handleVisibility = () => {
      if (document.visibilityState === "visible") run();
    };
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("lommin:drive-token-updated", run);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("lommin:drive-token-updated", run);
    };
  }, [attemptSync, setPendingRestore]);

  return { pendingRestore, confirmRestore, dismissRestore };
}

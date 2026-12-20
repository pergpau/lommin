import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import {
  allowRedirectReauth,
  blockRedirectReauth,
  clearPendingRedirectReauth,
  fetchAccountEmail,
  GOOGLE_OAUTH_CHANNEL,
  readPendingRedirectReauth,
} from "../lib/googleDrive";
import { persistDriveToken, setDriveAccountEmail } from "../lib/settings";

function readCallback() {
  const params = new URLSearchParams(window.location.hash.slice(1));
  const state = params.get("state") ?? undefined;
  const expiresIn = params.get("expires_in");
  // A popup and a hidden frame share this tab's sessionStorage, so the state
  // match — not the mere presence of a pending entry — is what identifies the
  // full-page redirect this document is the landing for.
  const pending = readPendingRedirectReauth();
  return {
    accessToken: params.get("access_token"),
    error: params.get("error"),
    state,
    expiresIn: expiresIn ? Number(expiresIn) : 3600,
    redirect: pending && state && pending.state === state ? pending : null,
  };
}

export default function OAuthCallback() {
  const { t } = useTranslation("connect");
  const navigate = useNavigate();
  const [callback] = useState(readCallback);
  // The full-page redirect navigates away as soon as it's done, so it shows
  // nothing; a popup or frame reports its result until it closes.
  const status = callback.redirect ? "pending" : callback.accessToken ? "ok" : "error";
  // The token handoff must happen once, even when StrictMode re-runs the effect.
  const handled = useRef(false);

  useEffect(() => {
    const { accessToken, error, state, expiresIn, redirect } = callback;

    if (redirect) {
      if (handled.current) return;
      handled.current = true;
      clearPendingRedirectReauth();
      void (async () => {
        if (!accessToken) {
          // Refused at top level too, so the frame was never the whole story.
          // Back off hard and let the visible reconnect modal take over.
          blockRedirectReauth();
          navigate(redirect.returnTo, { replace: true });
          return;
        }
        await persistDriveToken(accessToken, expiresIn);
        const email = await fetchAccountEmail(accessToken);
        if (email) await setDriveAccountEmail(email);
        allowRedirectReauth();
        navigate(redirect.returnTo, { replace: true });
        // After the route change, so the listener no longer sees itself as
        // running inside the OAuth callback and skips its own sync.
        setTimeout(() => window.dispatchEvent(new Event("lommin:drive-token-updated")), 0);
      })();
      return;
    }

    if (!handled.current) {
      handled.current = true;
      const channel = new BroadcastChannel(GOOGLE_OAUTH_CHANNEL);
      channel.postMessage(
        accessToken
          ? { access_token: accessToken, expires_in: expiresIn, state }
          : { error: error ?? "Ukjent feil", state },
      );
      channel.close();
    }

    const timer = setTimeout(() => window.close(), 1500);
    return () => clearTimeout(timer);
  }, [callback, navigate]);

  return (
    <div className="flex-1 flex items-center justify-center p-8">
      <p className="text-sm text-muted text-center">
        {status === "ok" && t("oauthSuccess")}
        {status === "error" && t("oauthError")}
      </p>
    </div>
  );
}

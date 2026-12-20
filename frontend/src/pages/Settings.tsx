import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router-dom";
import { useAppMode } from "../hooks/useAppMode";
import AppearanceSection from "../components/settings/AppearanceSection";
import BackupSection from "../components/settings/BackupSection";
import DangerZone from "../components/settings/DangerZone";
import ImportSection from "../components/settings/ImportSection";
import KeySection from "../components/settings/KeySection";
import SyncSection from "../components/settings/SyncSection";
import { DEMO_ONLY } from "../constants";

export default function Settings() {
  const { t } = useTranslation("settings");
  const { hash } = useLocation();
  const { isDemo, loading } = useAppMode();
  // The hash whose highlight has run its course; any other hash is highlighted.
  const [fadedHash, setFadedHash] = useState<string | null>(null);
  const active = !!hash && !loading && !isDemo;
  const highlightedHash = active && hash !== fadedHash ? hash : null;

  useEffect(() => {
    if (!active) return;
    const el = document.querySelector(hash);
    if (el) {
      const top = el.getBoundingClientRect().top + window.scrollY - 72;
      window.scrollTo({ top, behavior: "smooth" });
    }
    const timer = setTimeout(() => setFadedHash(hash), 1200);
    return () => clearTimeout(timer);
  }, [hash, active]);

  if (loading && !DEMO_ONLY) return null;

  // Demo mode (runtime or the demo-only build): expose just appearance
  // (theme + language), nothing else.
  if (DEMO_ONLY || isDemo)
    return (
      <div className="w-full max-w-xl mx-auto px-4 py-8">
        <h1 className="text-xl font-semibold mb-6">{t("title")}</h1>
        <AppearanceSection />
      </div>
    );

  return (
    <div className="max-w-xl mx-auto px-4 py-8">
      <h1 className="text-xl font-semibold mb-6">{t("title")}</h1>
      <KeySection highlightedHash={highlightedHash} />
      <SyncSection />
      <BackupSection highlightedHash={highlightedHash} />
      <ImportSection highlightedHash={highlightedHash} />
      <AppearanceSection />
      <DangerZone />
    </div>
  );
}

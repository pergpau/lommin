import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import AccountsTab from "../components/AccountsTab";
import MonthlyChart, { type ChartMode } from "../components/charts/MonthlyChart";
import SpendingBreakdown from "../components/charts/SpendingBreakdown";
import TransactionTable from "../components/transactions/TransactionTable";
import Button from "../components/ui/Button";
import DropdownMenu, { DropdownItem, dropdownItemClass } from "../components/ui/DropdownMenu";
import LoadingScreen from "../components/ui/LoadingScreen";
import PassphraseDialog from "../components/ui/PassphraseDialog";
import { useSnackbar } from "../components/ui/Snackbar";
import Spinner from "../components/ui/Spinner";
import Tabs from "../components/ui/Tabs";
import WarningBanner from "../components/ui/WarningBanner";
import {
  GoogleDriveIcon,
  HardDriveIcon,
  MenuIcon,
  RefreshCwIcon,
  XIcon,
} from "../components/ui/icons";
import { DEMO_ONLY } from "../constants";
import { useAccounts } from "../hooks/useAccounts";
import { useAppMode } from "../hooks/useAppMode";
import { useLabelFilter } from "../hooks/useLabelFilter";
import { useSuccessFlash } from "../hooks/useSuccessFlash";
import { useSwipe } from "../hooks/useSwipe";
import { useSyncFeedback } from "../hooks/useSyncFeedback";
import { useTransactions } from "../hooks/useTransactions";
import { addSaveListener, backupErrorKind, backupErrorMessage, saveBackup } from "../lib/backup";
import {
  clearAccounts,
  clearTransactions,
  getAllTransactions,
  getEnableBankingSource,
} from "../lib/data";
import { detectDuplicatePairs, filterVisiblePairs } from "../lib/duplicates";
import { countLabels } from "../lib/labels";
import { getAllSettings, getDismissedPairs, hasSetting } from "../lib/settings";
import { buildView, periodLabel } from "../lib/transactionView";

type Tab = "categories" | "accounts" | "transactions";
const TABS: Tab[] = ["categories", "transactions", "accounts"];
type DashboardView = "personal" | "shared";
const VIEW_STORAGE_KEY = "dashboardView";

async function hasVisibleDuplicates(): Promise<boolean> {
  const [all, dismissed] = await Promise.all([getAllTransactions(), getDismissedPairs()]);
  return filterVisiblePairs(detectDuplicatePairs(all), new Set(dismissed)).length > 0;
}

export default function Dashboard() {
  const { t } = useTranslation(["dashboard", "common"]);
  const navigate = useNavigate();
  const location = useLocation();
  const { accounts, loading: accountsLoading, reload } = useAccounts();
  const { transactions, loading: txLoading, refresh } = useTransactions();
  const {
    syncing,
    syncSuccess,
    failedAccounts,
    sessionExpiredUids,
    syncingAccountUids,
    newTx,
    sync,
  } = useSyncFeedback({
    onSynced: () => {
      reload();
      refresh();
    },
  });
  const { showSnackbar } = useSnackbar();
  const { isDemo, connectTarget } = useAppMode();
  const [backupMethod, setBackupMethod] = useState<"drive" | "file">("file");
  const [hasBackupMethod, setHasBackupMethod] = useState(false);
  const [usePassphrase, setUsePassphrase] = useState(false);
  const [dashBackupSaving, setDashBackupSaving] = useState(false);
  const [dashDialog, setDashDialog] = useState(false);
  const [exitingDemo, setExitingDemo] = useState(false);
  const [autoSaving, setAutoSaving] = useState(false);
  useEffect(() => addSaveListener(setAutoSaving), []);
  const { success: saveSuccess, flash: saveFlash } = useSuccessFlash();

  useEffect(() => {
    getAllSettings().then((s) => {
      setBackupMethod(s.backupMethod);
      setUsePassphrase(s.usePassphrase);
    });
    hasSetting("backupMethod").then(setHasBackupMethod);
  }, []);

  const handleQuickSave = useCallback(
    async (passphrase: string) => {
      setDashDialog(false);
      setDashBackupSaving(true);
      try {
        await saveBackup(passphrase);
        showSnackbar(
          t(backupMethod === "drive" ? "snackbar.savedToDrive" : "snackbar.savedToFile"),
          "ok",
        );
        saveFlash();
      } catch (e) {
        const kind = backupErrorKind(e);
        if (kind === "drive-not-connected") {
          navigate("/settings#backup");
        } else if (kind !== "cancelled") {
          showSnackbar(backupErrorMessage(e, t("snackbar.saveFailed")), "error");
        }
      } finally {
        setDashBackupSaving(false);
      }
    },
    [backupMethod, navigate, showSnackbar, t, saveFlash],
  );

  const handleQuickSaveClick = useCallback(() => {
    if (!hasBackupMethod) {
      navigate("/settings#backup");
      return;
    }
    if (usePassphrase) {
      setDashDialog(true);
    } else {
      void handleQuickSave("");
    }
  }, [hasBackupMethod, usePassphrase, navigate, handleQuickSave]);

  const exitDemo = useCallback(async () => {
    setExitingDemo(true);
    await clearTransactions();
    await clearAccounts();
    navigate("/onboarding");
  }, [navigate]);

  const BackupIcon = backupMethod === "drive" ? GoogleDriveIcon : HardDriveIcon;
  const hasLiveAccounts = accounts.some((acc) => !!getEnableBankingSource(acc));
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null);
  const [chartMode, setChartMode] = useState<ChartMode>("month");
  const loading = accountsLoading || txLoading;
  const [searchParams, setSearchParams] = useSearchParams();
  const paramTab = searchParams.get("tab") as Tab | null;
  const stateTab = (location.state as { tab?: Tab } | null)?.tab;
  const defaultTab = !loading && accounts.length === 0 ? "accounts" : "categories";
  const tab: Tab =
    paramTab && TABS.includes(paramTab)
      ? paramTab
      : stateTab && TABS.includes(stateTab)
        ? stateTab
        : defaultTab;
  const setTab = useCallback(
    (t: Tab) =>
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.set("tab", t);
        return next;
      }),
    [setSearchParams],
  );
  const [swipeDirection, setSwipeDirection] = useState<"left" | "right" | null>(null);
  const categoryGoBackRef = useRef<(() => boolean) | null>(null);
  const swipeRef = useSwipe<HTMLDivElement>({
    onSwipe: (direction) => {
      if (direction === "right" && tab === "categories" && categoryGoBackRef.current?.()) {
        setSwipeDirection("right");
        return;
      }
      const i = TABS.indexOf(tab);
      if (direction === "left" && i < TABS.length - 1) {
        setSwipeDirection("left");
        setTab(TABS[i + 1]);
      } else if (direction === "right" && i > 0) {
        setSwipeDirection("right");
        setTab(TABS[i - 1]);
      }
    },
  });
  const [showDuplicatesBanner, setShowDuplicatesBanner] = useState(false);

  const checkAndShowDuplicatesBanner = useCallback(async () => {
    if (await hasVisibleDuplicates()) setShowDuplicatesBanner(true);
  }, []);

  const syncAll = useCallback(
    () => sync(accounts, { onSuccess: () => void checkAndShowDuplicatesBanner() }),
    [sync, accounts, checkAndShowDuplicatesBanner],
  );

  useEffect(() => {
    if (!location.state?.checkDuplicates) return;
    void hasVisibleDuplicates().then((has) => {
      if (has) setShowDuplicatesBanner(true);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hasShared = accounts.some((acc) => acc.ownershipShare != null);
  const paramView = searchParams.get("view");
  const view: DashboardView =
    hasShared &&
    (paramView === "shared" ||
      (paramView == null && sessionStorage.getItem(VIEW_STORAGE_KEY) === "shared"))
      ? "shared"
      : "personal";
  const setView = useCallback(
    (v: DashboardView) => {
      sessionStorage.setItem(VIEW_STORAGE_KEY, v);
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (v === "shared") next.set("view", "shared");
          else next.delete("view");
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const labelFilter = useLabelFilter();
  const { apply: applyLabelFilter } = labelFilter;
  // Unfiltered: the accounts tab, the header counts and the label menu's counts.
  const baseView = useMemo(
    () => buildView({ accounts, transactions, mode: view }),
    [accounts, transactions, view],
  );
  const labelCounts = useMemo(() => countLabels(baseView.transactions), [baseView]);
  // Label-filtered: the chart, the category breakdown and the transaction list.
  const txView = useMemo(() => {
    const filtered = applyLabelFilter(transactions);
    return filtered === transactions
      ? baseView
      : buildView({ accounts, transactions: filtered, mode: view });
  }, [applyLabelFilter, baseView, accounts, transactions, view]);

  const chartData = chartMode === "month" ? txView.monthly : txView.yearly;
  const activeMonth =
    chartData.find((m) => m.key === selectedMonth)?.key ??
    chartData[chartData.length - 1]?.key ??
    null;

  const recent = useMemo(() => txView.transactionsIn(activeMonth), [txView, activeMonth]);
  const breakdown = useMemo(() => txView.breakdownIn(activeMonth), [txView, activeMonth]);
  const periodSubtitle = activeMonth ? periodLabel(activeMonth) : undefined;

  if (loading) {
    return <LoadingScreen />;
  }

  return (
    <div className="w-full max-w-3xl mx-auto px-4 py-8">
      {isDemo && (
        <WarningBanner message={t("demo.banner")}>
          {!DEMO_ONLY && (
            <Button variant="ghost" size="sm" loading={exitingDemo} onClick={exitDemo}>
              {t("demo.exit")}
            </Button>
          )}
        </WarningBanner>
      )}
      {showDuplicatesBanner && (
        <WarningBanner message={t("duplicates.bannerText")}>
          <Button
            variant="ghost"
            size="sm"
            className="border border-warning/40 text-warning hover:text-warning hover:bg-warning/10"
            onClick={() => navigate("/duplicates")}
          >
            {t("duplicates.bannerAction")}
          </Button>
          <button
            onClick={() => setShowDuplicatesBanner(false)}
            className="p-1.5 text-warning/60 hover:text-warning transition-colors"
            aria-label={t("common:actions.close")}
          >
            <XIcon size={14} />
          </button>
        </WarningBanner>
      )}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-xl font-semibold">{t("title")}</h1>
          <p className="text-muted text-sm mt-0.5">
            {t("subtitle", {
              count: baseView.accounts.length,
              txCount: baseView.transactions.length,
            })}
          </p>
        </div>
        {/* Desktop actions */}
        <div className="hidden sm:flex items-center gap-2">
          {!isDemo && (
            <Link to={connectTarget} className="btn-ghost text-xs">
              {t("actions.addAccount")}
            </Link>
          )}
          <Button
            loading={dashBackupSaving || autoSaving}
            success={saveSuccess}
            disabled={isDemo}
            onClick={handleQuickSaveClick}
          >
            <BackupIcon size={14} />
            {t("actions.save")}
          </Button>
          {hasLiveAccounts && (
            <Button loading={syncing} success={syncSuccess} onClick={syncAll}>
              <RefreshCwIcon size={14} />
              {t("actions.sync")}
            </Button>
          )}
        </div>

        {/* Mobile actions */}
        <div className="sm:hidden flex items-center gap-1">
          {hasLiveAccounts && (
            <button
              className="p-1.5 rounded text-muted hover:text-text hover:bg-surface-2 disabled:opacity-40 transition-colors"
              disabled={syncing}
              onClick={syncAll}
              aria-label={syncing ? t("actions.syncing") : t("actions.sync")}
            >
              {syncing ? <Spinner size={18} /> : <RefreshCwIcon size={18} />}
            </button>
          )}
          <DropdownMenu icon={<MenuIcon size={18} />} ariaLabel={t("actions.mobile")}>
            {(close) => (
              <>
                {!isDemo && (
                  <Link
                    to={connectTarget}
                    className={`${dropdownItemClass} text-text`}
                    onClick={close}
                  >
                    {t("actions.addAccount")}
                  </Link>
                )}
                <DropdownItem
                  disabled={isDemo || dashBackupSaving || autoSaving}
                  onClick={() => {
                    close();
                    handleQuickSaveClick();
                  }}
                >
                  <BackupIcon size={13} />
                  {dashBackupSaving ? t("actions.saving") : t("actions.save")}
                </DropdownItem>
              </>
            )}
          </DropdownMenu>
        </div>
      </div>

      {hasShared && (
        <div className="flex mb-6">
          <div className="flex rounded-lg overflow-hidden border border-border text-xs font-medium shrink-0">
            {(["personal", "shared"] as const).map((v) => (
              <button
                key={v}
                className={`px-3 py-1 transition-colors ${view === v ? "bg-accent text-white" : "text-muted hover:text-text"}`}
                onClick={() => setView(v)}
              >
                {t("view." + v)}
              </button>
            ))}
          </div>
        </div>
      )}

      {chartData.length > 0 && (
        <div className="mb-8">
          <MonthlyChart
            bars={chartData}
            activeKey={activeMonth}
            onSelect={setSelectedMonth}
            mode={chartMode}
            onModeChange={(m) => {
              setChartMode(m);
              setSelectedMonth(null);
            }}
          />
        </div>
      )}

      <Tabs
        fill
        className="mb-6"
        tabs={TABS}
        active={tab}
        onChange={setTab}
        label={(tabKey) => t("tabs." + tabKey)}
      />

      <div
        ref={swipeRef}
        className={
          swipeDirection === "left"
            ? "animate-slide-in-left"
            : swipeDirection === "right"
              ? "animate-slide-in-right"
              : undefined
        }
        style={{ touchAction: "pan-y" }}
        onAnimationEnd={() => setSwipeDirection(null)}
      >
        {tab === "categories" && (
          <SpendingBreakdown
            breakdown={breakdown}
            subtitle={periodSubtitle}
            onMutated={refresh}
            goBackRef={categoryGoBackRef}
          />
        )}

        {tab === "accounts" && (
          <AccountsTab
            accounts={baseView.accounts}
            txByAccount={baseView.byAccount}
            syncingAccountUids={syncingAccountUids}
            failedAccounts={failedAccounts}
            sessionExpiredUids={sessionExpiredUids}
            isDemo={isDemo}
            connectTarget={connectTarget}
          />
        )}

        {tab === "transactions" && (
          <TransactionTable
            transactions={recent}
            subtitle={periodSubtitle}
            emptyMessage={t("noTransactionsThisMonth")}
            onMutated={refresh}
            newTx={newTx}
            labelFilter={{ filter: labelFilter, counts: labelCounts }}
          />
        )}
      </div>

      {dashDialog && (
        <PassphraseDialog
          title={t("dashboard:backup.dialogTitle")}
          hint={t("dashboard:backup.dialogHint")}
          actionLabel={t("common:actions.save")}
          onSubmit={(passphrase) => void handleQuickSave(passphrase)}
          onClose={() => setDashDialog(false)}
        />
      )}
    </div>
  );
}

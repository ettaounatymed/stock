"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Activity, Bell, BellOff, CalendarDays, CircleAlert, Euro, RefreshCw, TrendingDown, TrendingUp } from "lucide-react";

type ExchangeRatePoint = {
  date: string;
  rate: number;
};

type FrankfurterRate = {
  date: string;
  base: string;
  quote: string;
  rate: number;
};

const HISTORY_STORAGE_KEY = "stock-tracker-eur-mad-last-rate";
const REFRESH_INTERVAL_MS = 30 * 60 * 1000;
const CHART_WIDTH = 720;
const CHART_HEIGHT = 260;
const CHART_PADDING = { top: 24, right: 24, bottom: 42, left: 60 };

function isFrankfurterRate(value: unknown): value is FrankfurterRate {
  if (!value || typeof value !== "object") return false;
  const rate = value as Partial<FrankfurterRate>;
  return typeof rate.date === "string"
    && typeof rate.base === "string"
    && typeof rate.quote === "string"
    && typeof rate.rate === "number"
    && Number.isFinite(rate.rate)
    && rate.rate > 0;
}

function formatRate(rate: number) {
  return new Intl.NumberFormat("fr-MA", { minimumFractionDigits: 4, maximumFractionDigits: 4 }).format(rate);
}

function formatDate(date: string, options: Intl.DateTimeFormatOptions = { day: "2-digit", month: "short", year: "numeric" }) {
  return new Intl.DateTimeFormat("fr-MA", options).format(new Date(`${date}T12:00:00`));
}

export function ExchangePage() {
  const [history, setHistory] = useState<ExchangeRatePoint[]>([]);
  const [currentRate, setCurrentRate] = useState<ExchangeRatePoint | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission | "unsupported">("default");
  const previousRateRef = useRef<ExchangeRatePoint | null>(null);

  const acceptRate = useCallback((point: ExchangeRatePoint) => {
    let previous = previousRateRef.current;
    if (!previous) {
      try {
        const saved = window.localStorage.getItem(HISTORY_STORAGE_KEY);
        if (saved) {
          const parsed: unknown = JSON.parse(saved);
          if (parsed && typeof parsed === "object") {
            const stored = parsed as Partial<ExchangeRatePoint>;
            if (typeof stored.date === "string" && typeof stored.rate === "number" && Number.isFinite(stored.rate)) {
              previous = { date: stored.date, rate: stored.rate };
            }
          }
        }
      } catch (storageError) {
        console.error("Unable to read the saved EUR/MAD rate", storageError);
      }
    }

    if (
      previous
      && point.date > previous.date
      && point.rate < previous.rate
      && "Notification" in window
      && Notification.permission === "granted"
    ) {
      try {
        new Notification("Le taux EUR/MAD a baissé", {
          body: `1 EUR = ${formatRate(point.rate)} MAD (contre ${formatRate(previous.rate)} MAD).`,
        });
      } catch (notificationError) {
        console.error("Unable to display the EUR/MAD notification", notificationError);
        setError("Le taux a baissé, mais le navigateur n’a pas pu afficher la notification.");
      }
    }

    if (!previous || point.date >= previous.date) {
      previousRateRef.current = point;
      try {
        window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(point));
      } catch (storageError) {
        console.error("Unable to save the last EUR/MAD rate", storageError);
      }
    }

    setCurrentRate(point);
    setHistory((current) => {
      const withoutSameDate = current.filter((entry) => entry.date !== point.date);
      return [...withoutSameDate, point].sort((a, b) => a.date.localeCompare(b.date)).slice(-45);
    });
  }, []);

  const refreshHistory = useCallback(async (signal?: AbortSignal) => {
    setError(null);
    setRefreshing(true);

    try {
      const endDate = new Date();
      const startDate = new Date(endDate);
      startDate.setUTCDate(startDate.getUTCDate() - 30);
      const from = startDate.toISOString().slice(0, 10);
      const to = endDate.toISOString().slice(0, 10);
      const url = `https://api.frankfurter.dev/v2/rates?base=EUR&quotes=MAD&from=${from}&to=${to}`;
      const response = await fetch(url, { cache: "no-store", signal });
      if (!response.ok) {
        throw new Error(`Le service de taux a répondu avec le statut ${response.status}.`);
      }

      const result: unknown = await response.json();
      if (!Array.isArray(result)) {
        throw new Error("Le service a renvoyé un historique de taux invalide.");
      }
      const points = result
        .filter(isFrankfurterRate)
        .filter((entry) => entry.base === "EUR" && entry.quote === "MAD")
        .map(({ date, rate }) => ({ date, rate }))
        .sort((a, b) => a.date.localeCompare(b.date));
      if (points.length === 0) {
        throw new Error("Aucun taux EUR/MAD n’est disponible pour cette période.");
      }

      setHistory(points);
      acceptRate(points[points.length - 1]);
    } catch (fetchError) {
      if (fetchError instanceof Error && fetchError.name === "AbortError") return;
      console.error("Unable to load EUR/MAD exchange rates", fetchError);
      setError(fetchError instanceof Error ? fetchError.message : "Impossible de charger le taux EUR/MAD.");
    } finally {
      setRefreshing(false);
      setLoading(false);
    }
  }, [acceptRate]);

  const refreshLatestRate = useCallback(async () => {
    try {
      const response = await fetch("https://api.frankfurter.dev/v2/rates?base=EUR&quotes=MAD", { cache: "no-store" });
      if (!response.ok) {
        throw new Error(`Le service de taux a répondu avec le statut ${response.status}.`);
      }

      const result: unknown = await response.json();
      if (!Array.isArray(result) || !isFrankfurterRate(result[0]) || result[0].base !== "EUR" || result[0].quote !== "MAD") {
        throw new Error("Le service a renvoyé un taux EUR/MAD invalide.");
      }
      setError(null);
      acceptRate({ date: result[0].date, rate: result[0].rate });
    } catch (fetchError) {
      console.error("Unable to refresh the EUR/MAD exchange rate", fetchError);
      setError(fetchError instanceof Error ? fetchError.message : "Impossible d’actualiser le taux EUR/MAD.");
    }
  }, [acceptRate]);

  useEffect(() => {
    const controller = new AbortController();
    const initialLoadId = window.setTimeout(() => {
      setNotificationPermission("Notification" in window ? Notification.permission : "unsupported");
      void refreshHistory(controller.signal);
    }, 0);
    const intervalId = window.setInterval(() => void refreshLatestRate(), REFRESH_INTERVAL_MS);

    return () => {
      controller.abort();
      window.clearTimeout(initialLoadId);
      window.clearInterval(intervalId);
    };
  }, [refreshHistory, refreshLatestRate]);

  const chart = useMemo(() => {
    if (history.length === 0) return null;

    const values = history.map((point) => point.rate);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const padding = max === min ? max * 0.02 : (max - min) * 0.12;
    const lowerBound = min - padding;
    const upperBound = max + padding;
    const plotWidth = CHART_WIDTH - CHART_PADDING.left - CHART_PADDING.right;
    const plotHeight = CHART_HEIGHT - CHART_PADDING.top - CHART_PADDING.bottom;
    const coordinates = history.map((point, index) => ({
      ...point,
      x: CHART_PADDING.left + (history.length === 1 ? plotWidth / 2 : (index / (history.length - 1)) * plotWidth),
      y: CHART_PADDING.top + ((upperBound - point.rate) / (upperBound - lowerBound)) * plotHeight,
    }));
    const line = coordinates.map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`).join(" ");
    const area = `${line} L ${coordinates[coordinates.length - 1].x} ${CHART_HEIGHT - CHART_PADDING.bottom} L ${coordinates[0].x} ${CHART_HEIGHT - CHART_PADDING.bottom} Z`;
    const labelIndexes = Array.from(new Set([0, Math.floor((history.length - 1) / 2), history.length - 1]));

    return { coordinates, line, area, lowerBound, upperBound, plotHeight, labelIndexes };
  }, [history]);

  const enableNotifications = async () => {
    if (!("Notification" in window)) {
      setNotificationPermission("unsupported");
      return;
    }
    try {
      const permission = await Notification.requestPermission();
      setNotificationPermission(permission);
    } catch (permissionError) {
      console.error("Unable to request browser notification permission", permissionError);
      setError("Impossible d’activer les notifications dans ce navigateur.");
    }
  };

  const TrendIcon = history.length > 1 && history[history.length - 1].rate < history[0].rate ? TrendingDown : TrendingUp;
  const trendColor = TrendIcon === TrendingDown ? "text-amber-300" : "text-emerald-300";

  return (
    <article className="relative isolate overflow-hidden rounded-[2rem] border border-blue-400/15 bg-[#06132b]/90 p-4 shadow-[0_24px_80px_-32px_rgba(0,81,255,0.42)] sm:p-6 lg:p-7">
      <div aria-hidden="true" className="pointer-events-none absolute -right-32 -top-40 h-96 w-96 rounded-full bg-blue-600/15 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-48 left-1/4 h-80 w-80 rounded-full bg-cyan-500/10 blur-3xl" />

      <div className="relative">
        <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.28em] text-cyan-300">
              <Euro className="h-4 w-4" aria-hidden="true" />
              Marché des changes
            </p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">Taux de change EUR / MAD</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
              Suivez le cours de référence de l’euro en dirhams, indépendamment de vos opérations.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void refreshHistory()}
            disabled={refreshing}
            className="inline-flex w-fit items-center gap-2 rounded-xl border border-blue-300/20 bg-blue-400/[0.08] px-4 py-2.5 text-sm font-medium text-blue-100 transition hover:border-blue-300/40 hover:bg-blue-400/[0.14] disabled:cursor-wait disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} aria-hidden="true" />
            Actualiser
          </button>
        </header>

        {error ? (
          <div role="alert" className="mb-4 flex items-start gap-3 rounded-xl border border-rose-400/20 bg-rose-400/[0.07] p-3 text-sm text-rose-200">
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        ) : null}

        {loading ? (
          <div role="status" className="rounded-2xl border border-white/[0.07] bg-[#091831]/90 p-8 text-center text-sm text-slate-400">
            Chargement du taux EUR/MAD…
          </div>
        ) : currentRate && chart ? (
          <>
            <section aria-label="Taux EUR/MAD actuel" className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-cyan-300/15 bg-gradient-to-br from-cyan-500/10 to-blue-500/[0.02] p-5">
                <p className="text-sm font-medium text-slate-400">1 euro aujourd’hui</p>
                <p className="mt-2 text-3xl font-semibold tracking-tight text-white sm:text-4xl">{formatRate(currentRate.rate)} <span className="text-xl text-cyan-200">MAD</span></p>
                <p className="mt-2 flex items-center gap-2 text-xs text-slate-500">
                  <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                  Dernière cotation disponible : {formatDate(currentRate.date)}
                </p>
              </div>
              <div className="rounded-2xl border border-white/[0.07] bg-[#091831]/90 p-5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-slate-400">Indicateur sur 30 jours</p>
                    <p className="mt-2 flex items-center gap-2 text-xl font-semibold text-white">
                      <TrendIcon className={`h-5 w-5 ${trendColor}`} aria-hidden="true" />
                      {formatRate(history[history.length - 1].rate - history[0].rate)} MAD
                    </p>
                  </div>
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-400/[0.08] text-blue-300">
                    <Activity className="h-5 w-5" aria-hidden="true" />
                  </span>
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  {formatDate(history[0].date, { day: "2-digit", month: "short" })} – {formatDate(currentRate.date, { day: "2-digit", month: "short", year: "numeric" })}
                </p>
              </div>
            </section>

            <section aria-labelledby="exchange-chart-title" className="mt-4 rounded-2xl border border-white/[0.07] bg-[#091831]/90 p-4 sm:p-5">
              <div className="mb-2 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 id="exchange-chart-title" className="text-sm font-semibold text-white">Évolution du taux</h2>
                  <p className="mt-1 text-xs text-slate-500">1 EUR en MAD · 30 derniers jours</p>
                </div>
                <span className="inline-flex items-center gap-2 text-xs text-cyan-200">
                  <span className="h-2 w-2 rounded-full bg-cyan-300" />
                  Taux de référence
                </span>
              </div>
              <div className="overflow-x-auto">
                <svg
                  viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
                  className="min-w-[560px] w-full"
                  role="img"
                  aria-label={`Graphique EUR/MAD sur 30 jours, de ${formatRate(history[0].rate)} à ${formatRate(currentRate.rate)} MAD`}
                >
                  <defs>
                    <linearGradient id="eur-mad-area" x1="0" x2="0" y1="0" y2="1">
                      <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.22" />
                      <stop offset="100%" stopColor="#22d3ee" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  {[0, 1, 2, 3].map((step) => {
                    const y = CHART_PADDING.top + (step / 3) * chart.plotHeight;
                    const value = chart.upperBound - (step / 3) * (chart.upperBound - chart.lowerBound);
                    return (
                      <g key={step}>
                        <line x1={CHART_PADDING.left} x2={CHART_WIDTH - CHART_PADDING.right} y1={y} y2={y} stroke="rgb(148 163 184 / 0.12)" />
                        <text x={CHART_PADDING.left - 10} y={y + 4} textAnchor="end" fill="#64748b" fontSize="11">{value.toFixed(2)}</text>
                      </g>
                    );
                  })}
                  <path d={chart.area} fill="url(#eur-mad-area)" />
                  <path d={chart.line} fill="none" stroke="#22d3ee" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                  {chart.coordinates.map((point) => (
                    <circle key={point.date} cx={point.x} cy={point.y} r="3" fill="#a5f3fc">
                      <title>{formatDate(point.date)} : {formatRate(point.rate)} MAD</title>
                    </circle>
                  ))}
                  {chart.labelIndexes.map((index) => {
                    const point = chart.coordinates[index];
                    return (
                      <text key={point.date} x={point.x} y={CHART_HEIGHT - 12} textAnchor={index === 0 ? "start" : index === chart.coordinates.length - 1 ? "end" : "middle"} fill="#64748b" fontSize="11">
                        {formatDate(point.date, { day: "2-digit", month: "short" })}
                      </text>
                    );
                  })}
                </svg>
              </div>
            </section>

            <section aria-labelledby="exchange-alert-heading" className="mt-4 flex flex-col gap-4 rounded-2xl border border-amber-300/15 bg-amber-400/[0.04] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
              <div className="flex items-start gap-3">
                {notificationPermission === "granted" ? (
                  <Bell className="mt-0.5 h-5 w-5 shrink-0 text-amber-200" aria-hidden="true" />
                ) : (
                  <BellOff className="mt-0.5 h-5 w-5 shrink-0 text-slate-400" aria-hidden="true" />
                )}
                <div>
                  <h2 id="exchange-alert-heading" className="text-sm font-semibold text-white">Alerte en cas de baisse</h2>
                  <p className="mt-1 text-xs leading-5 text-slate-400">
                    {notificationPermission === "granted"
                      ? "Les notifications sont activées. Laisse cette page ouverte pour surveiller les nouvelles cotations."
                      : notificationPermission === "denied"
                        ? "Les notifications sont bloquées par le navigateur. Autorise-les dans ses réglages pour recevoir les alertes."
                        : notificationPermission === "unsupported"
                          ? "Ce navigateur ne prend pas en charge les notifications."
                          : "Active les notifications pour être averti lorsqu’une nouvelle cotation quotidienne est plus basse."}
                  </p>
                </div>
              </div>
              {notificationPermission === "default" ? (
                <button type="button" onClick={() => void enableNotifications()} className="inline-flex w-fit shrink-0 items-center gap-2 rounded-xl border border-amber-200/20 bg-amber-300/10 px-4 py-2.5 text-sm font-medium text-amber-100 transition hover:bg-amber-300/15">
                  <Bell className="h-4 w-4" aria-hidden="true" />
                  Activer les alertes
                </button>
              ) : null}
            </section>

            <p className="mt-4 text-xs leading-5 text-slate-500">
              Source : Frankfurter API, taux de référence quotidien de la Banque centrale européenne. Ce n’est pas une cotation bancaire en temps réel ; l’actualisation automatique vérifie les nouvelles données toutes les 30 minutes.
            </p>
          </>
        ) : null}
      </div>
    </article>
  );
}

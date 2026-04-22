'use client';

import { useState, useEffect, useCallback } from 'react';

export interface AnalyticsData {
  totalPrompts: number;
  totalGenerations: number;
  totalCopies: number;
  totalDownloads: number;
  totalLaunches: number;
  sessionPrompts: number;
  lastUpdated: string;
}

const ANALYTICS_KEY = 'compile_analytics';
const QUOTA_KEY = 'compile_quota';

const DEFAULT_ANALYTICS: AnalyticsData = {
  totalPrompts: 0,
  totalGenerations: 0,
  totalCopies: 0,
  totalDownloads: 0,
  totalLaunches: 0,
  sessionPrompts: 0,
  lastUpdated: new Date().toISOString(),
};

// Gemini free tier: ~1500 requests/day, we track locally
const DAILY_QUOTA = 50; // conservative display limit
const QUOTA_RESET_HOURS = 24;

function getStoredAnalytics(): AnalyticsData {
  if (typeof window === 'undefined') return DEFAULT_ANALYTICS;
  try {
    const raw = localStorage.getItem(ANALYTICS_KEY);
    if (!raw) return DEFAULT_ANALYTICS;
    return { ...DEFAULT_ANALYTICS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_ANALYTICS;
  }
}

function getQuotaUsed(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = localStorage.getItem(QUOTA_KEY);
    if (!raw) return 0;
    let data = JSON.parse(raw);
    // Reset if older than 24h
    const lastReset = new Date(data.lastReset || 0);
    const hoursSince = (Date.now() - lastReset.getTime()) / 3600000;
    if (hoursSince >= QUOTA_RESET_HOURS) {
      localStorage.setItem(QUOTA_KEY, JSON.stringify({ used: 0, lastReset: new Date().toISOString() }));
      return 0;
    }
    return data.used || 0;
  } catch {
    return 0;
  }
}

function incrementQuota(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = localStorage.getItem(QUOTA_KEY);
    let data = { used: 0, lastReset: new Date().toISOString() };
    if (raw) {
      const parsed = JSON.parse(raw);
      const hoursSince = (Date.now() - new Date(parsed.lastReset || 0).getTime()) / 3600000;
      if (hoursSince < QUOTA_RESET_HOURS) {
        data = parsed;
      }
    }
    data.used = (data.used || 0) + 1;
    localStorage.setItem(QUOTA_KEY, JSON.stringify(data));
    return data.used;
  } catch {
    return 0;
  }
}

export function useAnalytics() {
  const [analytics, setAnalytics] = useState<AnalyticsData>(DEFAULT_ANALYTICS);
  const [quotaUsed, setQuotaUsed] = useState(0);

  useEffect(() => {
    setAnalytics(getStoredAnalytics());
    setQuotaUsed(getQuotaUsed());
  }, []);

  const save = useCallback((updated: AnalyticsData) => {
    updated.lastUpdated = new Date().toISOString();
    localStorage.setItem(ANALYTICS_KEY, JSON.stringify(updated));
    setAnalytics({ ...updated });
  }, []);

  const trackPrompt = useCallback(() => {
    const current = getStoredAnalytics();
    save({ ...current, totalPrompts: current.totalPrompts + 1, sessionPrompts: current.sessionPrompts + 1 });
  }, [save]);

  const trackGeneration = useCallback(() => {
    const current = getStoredAnalytics();
    save({ ...current, totalGenerations: current.totalGenerations + 1 });
    const newUsed = incrementQuota();
    setQuotaUsed(newUsed);
  }, [save]);

  const trackCopy = useCallback(() => {
    const current = getStoredAnalytics();
    save({ ...current, totalCopies: current.totalCopies + 1 });
  }, [save]);

  const trackDownload = useCallback(() => {
    const current = getStoredAnalytics();
    save({ ...current, totalDownloads: current.totalDownloads + 1 });
  }, [save]);

  const trackLaunch = useCallback(() => {
    const current = getStoredAnalytics();
    save({ ...current, totalLaunches: current.totalLaunches + 1 });
  }, [save]);

  return {
    analytics,
    quotaUsed,
    quotaLimit: DAILY_QUOTA,
    quotaRemaining: Math.max(0, DAILY_QUOTA - quotaUsed),
    trackPrompt,
    trackGeneration,
    trackCopy,
    trackDownload,
    trackLaunch,
  };
}

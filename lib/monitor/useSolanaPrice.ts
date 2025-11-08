'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildMonitorAuthHeaders,
  getMonitorApiBase,
  getMonitorTimeout,
} from '@/lib/api/monitorConfig';
import { monitorWsClient } from '@/lib/monitor/ws-client';
import type { StatsRange } from '@/lib/monitor/useStatsStream';

const STAT_RANGES: StatsRange[] = ['5m', '1h', '6h', '24h'];
const DEFAULT_INTERVAL_MS = 5_000;

function coerceNumber(value: unknown): number | null {
  if (value == null) return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function coerceString(value: unknown): string | null {
  if (typeof value === 'string' && value.length) return value;
  return null;
}

export interface SolanaPriceChangeSnapshot {
  range: StatsRange;
  anchorPriceUsd: number | null;
  anchorCapturedAt: string | null;
  deltaUsd: number | null;
  deltaPct: number | null;
}

export interface SolanaPriceSnapshot {
  priceUsd: number | null;
  capturedAt: string | null;
  updatedAt: string | null;
  changes: Record<StatsRange, SolanaPriceChangeSnapshot>;
}

function buildEmptySnapshot(): SolanaPriceSnapshot {
  const changes = STAT_RANGES.reduce<Record<StatsRange, SolanaPriceChangeSnapshot>>((acc, range) => {
    acc[range] = {
      range,
      anchorPriceUsd: null,
      anchorCapturedAt: null,
      deltaUsd: null,
      deltaPct: null,
    };
    return acc;
  }, {} as Record<StatsRange, SolanaPriceChangeSnapshot>);
  return {
    priceUsd: null,
    capturedAt: null,
    updatedAt: null,
    changes,
  };
}

function normalizeChange(range: StatsRange, source: unknown): SolanaPriceChangeSnapshot {
  if (!source || typeof source !== 'object') {
    return {
      range,
      anchorPriceUsd: null,
      anchorCapturedAt: null,
      deltaUsd: null,
      deltaPct: null,
    };
  }
  const record = source as Record<string, unknown>;
  return {
    range,
    anchorPriceUsd: coerceNumber(record.anchorPriceUsd ?? record.anchor_price_usd),
    anchorCapturedAt: coerceString(record.anchorCapturedAt ?? record.anchor_captured_at),
    deltaUsd: coerceNumber(record.deltaUsd ?? record.delta_usd),
    deltaPct: coerceNumber(record.deltaPct ?? record.delta_pct),
  };
}

function normalizeSnapshot(source: unknown): SolanaPriceSnapshot {
  if (!source || typeof source !== 'object') return buildEmptySnapshot();
  const record = source as Record<string, unknown>;
  const changesSource =
    record.changes && typeof record.changes === 'object' ? (record.changes as Record<string, unknown>) : {};
  const changes = STAT_RANGES.reduce<Record<StatsRange, SolanaPriceChangeSnapshot>>((acc, range) => {
    acc[range] = normalizeChange(range, changesSource[range] ?? changesSource[range.toLowerCase()]);
    return acc;
  }, {} as Record<StatsRange, SolanaPriceChangeSnapshot>);
  return {
    priceUsd: coerceNumber(record.priceUsd ?? record.price_usd),
    capturedAt: coerceString(record.capturedAt ?? record.captured_at),
    updatedAt: coerceString(record.updatedAt ?? record.updated_at) ?? coerceString(record.capturedAt),
    changes,
  };
}

async function fetchInitialSnapshot(signal?: AbortSignal): Promise<SolanaPriceSnapshot> {
  const base = getMonitorApiBase();
  const controller = signal ? undefined : new AbortController();
  const activeSignal = signal ?? controller?.signal;
  const response = await fetch(`${base}/solana/price`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...buildMonitorAuthHeaders(),
    },
    signal: activeSignal,
  });
  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(`solana_price_fetch_failed:${response.status}:${text.slice(0, 128)}`);
  }
  const json = (await response.json()) as {
    success?: boolean;
    data?: unknown;
  };
  const payload = json?.data ?? null;
  return normalizeSnapshot(payload);
}

export interface UseSolanaPriceOptions {
  intervalMs?: number;
}

export interface UseSolanaPriceResult {
  snapshot: SolanaPriceSnapshot | null;
  loading: boolean;
  error: string | null;
  lastUpdated: string | null;
}

export function useSolanaPrice(options: UseSolanaPriceOptions = {}): UseSolanaPriceResult {
  const intervalMs = options.intervalMs ?? DEFAULT_INTERVAL_MS;
  const [snapshot, setSnapshot] = useState<SolanaPriceSnapshot | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    const abortController = new AbortController();
    const timeoutMs = getMonitorTimeout();
    const timeoutId = setTimeout(() => abortController.abort('timeout'), timeoutMs);

    const loadInitial = async () => {
      try {
        const initial = await fetchInitialSnapshot(abortController.signal);
        if (!mountedRef.current) return;
        setSnapshot(initial);
        setError(null);
      } catch (err) {
        if (!mountedRef.current) return;
        setError((err as Error)?.message ?? 'solana_price_fetch_failed');
      } finally {
        if (mountedRef.current) {
          setLoading(false);
        }
      }
    };

    loadInitial().catch(() => {});

    const subscription = monitorWsClient.subscribe(
      'monitor.solanaPrice',
      { intervalMs },
      {
        onSnapshot: (payload) => {
          if (!mountedRef.current) return;
          setSnapshot(normalizeSnapshot(payload));
          setError(null);
          setLoading(false);
        },
        onUpdate: (payload) => {
          if (!mountedRef.current) return;
          setSnapshot(normalizeSnapshot(payload));
          setError(null);
        },
        onError: (wsError) => {
          if (!mountedRef.current) return;
          setError(wsError?.message ?? 'solana_price_stream_error');
        },
      },
    );

    subscription.ready.catch((err) => {
      if (!mountedRef.current) return;
      setError((err as Error)?.message ?? 'solana_price_subscription_failed');
    });

    return () => {
      mountedRef.current = false;
      clearTimeout(timeoutId);
      abortController.abort();
      subscription.unsubscribe().catch(() => {});
    };
  }, [intervalMs]);

  const lastUpdated = useMemo(() => snapshot?.updatedAt ?? snapshot?.capturedAt ?? null, [snapshot]);

  return {
    snapshot,
    loading,
    error,
    lastUpdated,
  };
}

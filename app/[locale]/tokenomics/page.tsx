'use client';

import { useMemo, useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useTheme } from 'next-themes';
import { format, formatDistanceToNow } from 'date-fns';
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { apiClient } from '@/lib/api/client';
import type { TokenomicsSnapshot } from '@/lib/api/types';

const YES_COLOR = '#0CE7A2';
const NO_COLOR = '#FF5F8F';
const DEFAULT_YES_OWNER = 'YessuvqUauj9yW4B3eERcyRLWmQtWpFc2ERKmaedmCE';
const DEFAULT_NO_OWNER = 'NopXntmRdXhYNkoZaNTMUMShJ3aVG5RvwpiyPdd4bMh';
const VOTE_END_FALLBACK = '2025-11-21T11:00:00Z';

const numberFormatter = new Intl.NumberFormat(undefined, {
  maximumFractionDigits: 0,
});

const compactFormatter = new Intl.NumberFormat(undefined, {
  notation: 'compact',
  maximumFractionDigits: 1,
});

const percentFormatter = new Intl.NumberFormat(undefined, {
  maximumFractionDigits: 1,
});

type ChartPoint = {
  label: string;
  recordedAt: string;
  yes: number;
  no: number;
  total: number;
};

function shortenAddress(value: string) {
  if (!value) return '';
  return `${value.slice(0, 4)}…${value.slice(-4)}`;
}

function formatVotes(value?: number | null) {
  if (!value) return '0';
  return numberFormatter.format(Math.round(value));
}

function getTimeRemaining(target: Date) {
  const total = target.getTime() - Date.now();
  const clamped = Math.max(total, 0);
  const seconds = Math.floor((clamped / 1000) % 60);
  const minutes = Math.floor((clamped / 1000 / 60) % 60);
  const hours = Math.floor((clamped / (1000 * 60 * 60)) % 24);
  const days = Math.floor(clamped / (1000 * 60 * 60 * 24));
  return { total, days, hours, minutes, seconds };
}

function pad(value: number) {
  return String(value).padStart(2, '0');
}

function formatCountdown(time: ReturnType<typeof getTimeRemaining>) {
  if (time.total <= 0) {
    return '00d 00h 00m';
  }

  if (time.days > 0 || time.hours > 0) {
    return `${pad(time.days)}d ${pad(time.hours)}h ${pad(time.minutes)}m`;
  }

  return `${pad(time.minutes)}m ${pad(time.seconds)}s`;
}

function ChartTooltipContent({
  active,
  payload,
  label,
  yesLabel,
  noLabel,
  totalLabel,
  timestampLabel,
  foregroundColor,
  mutedColor,
  backgroundColor,
  borderColor,
}: {
  active?: boolean;
  payload?: any[];
  label?: string;
  yesLabel: string;
  noLabel: string;
  totalLabel: string;
  timestampLabel: string;
  foregroundColor: string;
  mutedColor: string;
  backgroundColor: string;
  borderColor: string;
}) {
  if (!active || !payload?.length) {
    return null;
  }
  const point = payload[0].payload as ChartPoint;

  return (
    <div
      className="rounded-2xl border px-4 py-3 text-xs shadow-2xl backdrop-blur-sm"
      style={{ borderColor, backgroundColor }}
    >
      <p className="font-medium" style={{ color: foregroundColor }}>
        {timestampLabel}: {label}
      </p>
      <div className="mt-2 space-y-1" style={{ color: mutedColor }}>
        <p className="flex items-center justify-between gap-6 text-emerald-400">
          <span>{yesLabel}</span>
          <span className="font-semibold" style={{ color: foregroundColor }}>
            {formatVotes(point.yes)}
          </span>
        </p>
        <p className="flex items-center justify-between gap-6 text-rose-400">
          <span>{noLabel}</span>
          <span className="font-semibold" style={{ color: foregroundColor }}>
            {formatVotes(point.no)}
          </span>
        </p>
        <p className="flex items-center justify-between gap-6">
          <span>{totalLabel}</span>
          <span className="font-semibold" style={{ color: foregroundColor }}>
            {formatVotes(point.total)}
          </span>
        </p>
      </div>
    </div>
  );
}

const CHART_REFERENCE_POINTS = 288; // (60/5) * 24 = 288 snapshots per 24h

export default function TokenomicsPage() {
  const t = useTranslations('tokenomics');
  const { resolvedTheme } = useTheme();
  const { data, isLoading, isError } = useQuery({
    queryKey: ['tokenomics-history'],
    queryFn: () => apiClient.getTokenomicsHistory(288),
    refetchInterval: 300000,
  });
  const voteEndIso = data?.config?.voteEnd || VOTE_END_FALLBACK;
  const voteDeadline = useMemo(() => {
    const parsed = new Date(voteEndIso);
    return Number.isNaN(parsed.getTime()) ? new Date(VOTE_END_FALLBACK) : parsed;
  }, [voteEndIso]);

  const isDarkMode = resolvedTheme === 'dark';
  const axisColor = isDarkMode ? '#CBD5F5' : '#334155';
  const gridColor = isDarkMode ? 'rgba(148,163,184,0.3)' : 'rgba(15,23,42,0.08)';
  const tooltipFg = isDarkMode ? '#F8FAFC' : '#0F172A';
  const tooltipMuted = isDarkMode ? '#CBD5F5' : '#475569';
  const tooltipBorder = isDarkMode ? '#1E293B' : '#E2E8F0';
  const tooltipBg = isDarkMode ? 'rgba(2,6,23,0.95)' : 'rgba(255,255,255,0.95)';
  const history = data?.history ?? [];
  const current = data?.current ?? history[0] ?? null;
  const orderedHistory = useMemo(
    () =>
      [...history]
        .reverse()
        .map((snapshot) => ({
          ...snapshot,
          recordedAt: snapshot.recordedAt,
        })),
    [history],
  );

  const chartPoints: ChartPoint[] = useMemo(() => {
    return orderedHistory.map((snapshot) => {
      const date = new Date(snapshot.recordedAt);
      return {
        label: format(date, 'MMM d · HH:mm'),
        recordedAt: snapshot.recordedAt,
        yes: snapshot.yesVotes,
        no: snapshot.noVotes,
        total: snapshot.totalVotes,
      };
    });
  }, [orderedHistory]);

  const yesPercent =
    current && current.totalVotes ? (current.yesVotes / current.totalVotes) * 100 : 0;
  const noPercent =
    current && current.totalVotes ? (current.noVotes / current.totalVotes) * 100 : 0;

  const referenceIndex =
    history.length > CHART_REFERENCE_POINTS
      ? CHART_REFERENCE_POINTS
      : Math.max(history.length - 1, 0);
  const referenceSnapshot = history[referenceIndex];
  const totalDelta =
    current && referenceSnapshot ? current.totalVotes - referenceSnapshot.totalVotes : 0;

  const updatedTimestamp = current ? new Date(current.recordedAt) : null;
  const updatedAbsolute = updatedTimestamp
    ? format(updatedTimestamp, 'PPpp')
    : t('statusFallback');
  const updatedRelative = updatedTimestamp
    ? t('lastUpdatedRelative', {
        time: formatDistanceToNow(updatedTimestamp, { addSuffix: false }),
      })
    : null;

  const yesOwner = data?.config?.yesOwner || DEFAULT_YES_OWNER;
  const noOwner = data?.config?.noOwner || DEFAULT_NO_OWNER;
  const proposalUrl =
    'https://github.com/nosana-ci/network-proposals/blob/main/nnp/NNP-0001-tokenomics.md';

  const faqItems = [
    {
      question: t('faq.start.question'),
      answer: t('faq.start.answer'),
    },
    {
      question: t('faq.end.question'),
      answer: t('faq.end.answer'),
    },
    {
      question: t('meta.updated'),
      answer: current
        ? t('statusSubheading', { time: updatedAbsolute })
        : t('statusFallback'),
    },
    {
      question: t('meta.relative'),
      answer: updatedRelative || t('statusFallback'),
    },
    {
      question: t('meta.cadence'),
      answer: t('refreshInterval'),
    },
    {
      question: t('faq.mechanics.question'),
      answer: t('faq.mechanics.answer'),
    },
    {
      question: t('faq.proposal.question'),
      answer: (
        <>
          {t('faq.proposal.answer')}{' '}
          <a
            href={proposalUrl}
            target="_blank"
            rel="noreferrer"
            className="text-primary underline-offset-4 hover:underline"
          >
            {t('faq.proposal.linkText')}
          </a>
          .
        </>
      ),
    },
    {
      question: t('faq.safety.question'),
      answer: t('faq.safety.answer'),
    },
  ];

  return (
    <div className="space-y-8 pb-6">
      <section className="rounded-3xl border border-border/60 bg-gradient-to-b from-primary/5 via-background to-background px-6 py-8 shadow-xl">
        <div className="flex flex-col gap-4 text-left">
          <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div className="max-w-3xl">
              <p className="text-xs font-semibold uppercase tracking-[0.3em] text-primary">
                {t('eyebrow')}
              </p>
              <h1 className="mt-3 text-3xl font-semibold tracking-tight text-foreground md:text-4xl">
                {t('title')}
              </h1>
            </div>
            <a
              href={t('voteCta.link')}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center rounded-2xl border border-primary/40 bg-primary/10 px-6 py-3 text-sm font-semibold text-primary hover:bg-primary/20"
            >
              {t('voteCta.label')}
            </a>
          </div>
          {/* description removed per request */}
        </div>
      </section>
      <div className="grid gap-6 md:grid-cols-2">
        <VoteWalletCard yesOwner={yesOwner} noOwner={noOwner} />
        <CountdownCard deadline={voteDeadline} />
      </div>

      {isError ? (
        <div className="rounded-2xl border border-destructive/30 bg-destructive/5 px-4 py-6 text-center text-destructive">
          {t('error')}
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4">
          <StatsCard
            title={t('cards.total')}
            value={formatVotes(current?.totalVotes)}
            subtitle={
              referenceSnapshot
                ? `${t('cards.change')} · ${totalDelta >= 0 ? '+' : ''}${compactFormatter.format(
                    totalDelta,
                  )}`
                : undefined
            }
            accent="from-primary/20 to-primary/0"
            loading={isLoading && !current}
          />
          <StatsCard
            title={t('cards.yes')}
            value={formatVotes(current?.yesVotes)}
            subtitle={percentFormatter.format(yesPercent) + '%'}
            accent="from-emerald-400/20 to-emerald-400/0"
            badgeColor="text-emerald-400"
            loading={isLoading && !current}
          >
            <div className="mt-4 h-3 w-full rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-emerald-400 transition-all"
                style={{ width: `${Math.min(Math.max(yesPercent, 1), 100)}%` }}
              />
            </div>
          </StatsCard>
          <StatsCard
            title={t('cards.no')}
            value={formatVotes(current?.noVotes)}
            subtitle={percentFormatter.format(noPercent) + '%'}
            accent="from-rose-400/20 to-rose-400/0"
            badgeColor="text-rose-400"
            loading={isLoading && !current}
          >
            <div className="mt-4 h-3 w-full rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-rose-400 transition-all"
                style={{ width: `${Math.min(Math.max(noPercent, 1), 100)}%` }}
              />
            </div>
          </StatsCard>
        </div>
        <div className="lg:col-span-2">
          <div className="rounded-3xl border border-border/60 bg-card/50 p-6 shadow-xl">
            <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
              <div>
                <p className="text-lg font-semibold text-foreground">{t('chart.title')}</p>
                <p className="text-sm text-muted-foreground">{t('chart.description')}</p>
              </div>
            </div>
            <div className="mt-6 h-[360px] w-full">
              {chartPoints.length ? (
                <ResponsiveContainer>
                  <AreaChart
                    data={chartPoints}
                    margin={{ top: 10, left: -12, right: 0, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="yesGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={YES_COLOR} stopOpacity={0.35} />
                        <stop offset="95%" stopColor={YES_COLOR} stopOpacity={0.05} />
                      </linearGradient>
                      <linearGradient id="noGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={NO_COLOR} stopOpacity={0.35} />
                        <stop offset="95%" stopColor={NO_COLOR} stopOpacity={0.05} />
                      </linearGradient>
                    </defs>
                    <XAxis
                      dataKey="label"
                      tick={{ fill: axisColor, fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                      minTickGap={32}
                    />
                    <YAxis
                      tick={{ fill: axisColor, fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(value) => compactFormatter.format(value)}
                    />
                    <RechartsTooltip
                      cursor={{ stroke: gridColor, strokeWidth: 1 }}
                      content={
                        <ChartTooltipContent
                          yesLabel={t('chart.tooltip.yes')}
                          noLabel={t('chart.tooltip.no')}
                          totalLabel={t('chart.tooltip.total')}
                          timestampLabel={t('chart.tooltip.timestamp')}
                          foregroundColor={tooltipFg}
                          mutedColor={axisColor}
                          backgroundColor={tooltipBg}
                          borderColor={tooltipBorder}
                        />
                      }
                    />
                    <Area
                      type="monotone"
                      dataKey="yes"
                      stroke={YES_COLOR}
                      fillOpacity={1}
                      fill="url(#yesGradient)"
                      strokeWidth={2}
                      name={t('chart.tooltip.yes')}
                    />
                    <Area
                      type="monotone"
                      dataKey="no"
                      stroke={NO_COLOR}
                      fillOpacity={1}
                      fill="url(#noGradient)"
                      strokeWidth={2}
                      name={t('chart.tooltip.no')}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                  {isLoading ? (
                    <div className="h-10 w-3/4 animate-pulse rounded-full bg-muted/60" />
                  ) : (
                    t('emptyHistory')
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <p className="text-right text-xs text-muted-foreground">
        {t('footerNote', {
          yesOwner: shortenAddress(yesOwner),
          noOwner: shortenAddress(noOwner),
        })}
        . {t('faq.safety.answer')}
      </p>

      <section className="rounded-3xl border border-border/60 bg-card/50 p-6 shadow-sm">
        <h3 className="text-lg font-semibold text-foreground">{t('faq.title')}</h3>
        <div className="mt-4 space-y-4">
          {faqItems.map((item) => (
            <div key={item.question} className="rounded-2xl border border-border/60 p-4">
              <p className="text-sm font-semibold text-foreground">{item.question}</p>
              <p className="mt-1 text-sm text-muted-foreground">{item.answer}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function VoteWalletCard({ yesOwner, noOwner }: { yesOwner: string; noOwner: string }) {
  const t = useTranslations('tokenomics.addresses');
  const rows = [
    {
      label: t('yesLabel'),
      address: yesOwner,
    },
    {
      label: t('noLabel'),
      address: noOwner,
    },
  ];
  return (
    <div className="rounded-2xl border border-border/60 bg-card/60 p-6 text-left shadow-sm">
      <p className="text-sm font-semibold text-foreground">{t('title')}</p>
      <div className="mt-4 space-y-5">
        {rows.map((row) => {
          const explorerUrl = `https://solscan.io/account/${row.address}`;
          return (
            <div key={row.label} className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {row.label}
                </p>
                <p className="mt-1 break-all font-mono text-sm text-foreground">{row.address}</p>
              </div>
              <a
                href={explorerUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center rounded-lg border border-primary/50 px-3 py-2 text-xs font-semibold text-primary underline-offset-4 hover:underline"
              >
                {t('view')}
              </a>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function CountdownCard({ deadline }: { deadline: Date }) {
  const t = useTranslations('tokenomics');
  const [timeLeft, setTimeLeft] = useState(() => getTimeRemaining(deadline));

  useEffect(() => {
    const tick = () => setTimeLeft(getTimeRemaining(deadline));
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [deadline]);

  const votingClosed = timeLeft.total <= 0;
  const countdownDisplay = formatCountdown(timeLeft);
  const voteEndFormatted = format(deadline, 'PPpp');

  return (
    <div className="rounded-2xl border border-border/60 bg-card/60 p-6 shadow-sm">
      <p className="text-sm font-semibold text-foreground">{t('timer.title')}</p>
      {votingClosed ? (
        <div className="mt-3 space-y-1 text-left">
          <p className="text-2xl font-semibold text-foreground">
            {t('timer.closed', { date: voteEndFormatted })}
          </p>
          <p className="text-sm text-muted-foreground">{t('timer.note')}</p>
        </div>
      ) : (
        <div className="mt-3 space-y-1 text-left">
          <p className="text-3xl font-semibold text-foreground">{countdownDisplay}</p>
          <p className="text-sm text-muted-foreground">
            {t('timer.endsOn', { date: voteEndFormatted })}
          </p>
          <p className="text-xs text-muted-foreground">{t('timer.note')}</p>
        </div>
      )}
    </div>
  );
}

function StatsCard({
  title,
  value,
  subtitle,
  accent,
  badgeColor,
  children,
  loading,
}: {
  title: string;
  value?: string;
  subtitle?: string;
  accent?: string;
  badgeColor?: string;
  children?: React.ReactNode;
  loading?: boolean;
}) {
  return (
    <div
      className={`relative overflow-hidden rounded-2xl border border-border/60 bg-card/60 p-6 shadow-sm ${
        accent ? `before:absolute before:inset-0 before:-z-10 before:bg-gradient-to-b ${accent}` : ''
      }`}
    >
      {loading ? (
        <div className="space-y-3">
          <div className="h-4 w-24 animate-pulse rounded bg-muted" />
          <div className="h-8 w-32 animate-pulse rounded bg-muted" />
          <div className="h-3 w-48 animate-pulse rounded bg-muted" />
        </div>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">{title}</p>
          <p className="mt-2 text-3xl font-semibold text-foreground">{value ?? '—'}</p>
          {subtitle ? (
            <p className={`text-sm font-medium ${badgeColor ?? 'text-muted-foreground'} mt-1`}>
              {subtitle}
            </p>
          ) : null}
          {children}
        </>
      )}
    </div>
  );
}

function DistributionRow({
  label,
  amount,
  percent,
  colorClass,
}: {
  label: string;
  amount: string;
  percent: number;
  colorClass: string;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-sm font-medium text-foreground">
        <span>{label}</span>
        <span className="text-muted-foreground">{amount}</span>
      </div>
      <div className="h-2.5 w-full rounded-full bg-muted">
        <div
          className={`h-full rounded-full ${colorClass}`}
          style={{ width: `${Math.min(Math.max(percent, 1), 100)}%` }}
        />
      </div>
    </div>
  );
}

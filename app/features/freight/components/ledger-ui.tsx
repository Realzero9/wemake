import type { ReactNode } from "react";
import { Link } from "react-router";
import { cn } from "~/lib/utils";
import {
  daysSince,
  formatDay,
  formatWon,
  getTripStatus,
  OVERDUE_DAYS,
  tripTotal,
  type LedgerStatement,
  type LedgerTrip,
  type UnpaidItem,
} from "../ledger";

type Tone = "good" | "warn" | "plain";

const toneClass: Record<Tone, string> = {
  good: "text-[#0B5F3F]",
  warn: "text-[#A23809]",
  plain: "text-[#46554D]",
};

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <section className={cn("rounded-2xl bg-white p-4", className)}>{children}</section>;
}

export function SummaryLine({ label, amount, strong = false, tone }: {
  label: string;
  amount: number;
  strong?: boolean;
  tone?: Tone;
}) {
  return (
    <div className={cn("flex justify-between gap-3 py-1", strong && "font-bold", tone && toneClass[tone])}>
      <span>{label}</span>
      <span className="whitespace-nowrap tabular-nums">{formatWon(amount)}</span>
    </div>
  );
}

export function LedgerRow({ to, title, amount, detail, status, tone = "plain" }: {
  to?: string;
  title: string;
  amount: string;
  detail: string;
  status?: string;
  tone?: Tone;
}) {
  const content = (
    <>
      <span className="flex justify-between gap-3 font-bold">
        <span>{title}</span>
        <span className="whitespace-nowrap tabular-nums">{amount}</span>
      </span>
      <span className="flex justify-between gap-3 text-base">
        <span className="text-[#46554D]">{detail}</span>
        {status && <span className={cn("whitespace-nowrap font-semibold", toneClass[tone])}>{status}</span>}
      </span>
    </>
  );
  const className = "block rounded-2xl border border-[#B9C4BE] bg-white px-4 py-3";
  return to ? <Link to={to} className={className}>{content}</Link> : <div className={className}>{content}</div>;
}

const tripStatusText = {
  unpaid: { label: "입금 전", tone: "plain" },
  partial: { label: "일부 미수", tone: "warn" },
  overpaid: { label: "더 받음", tone: "warn" },
  settled: { label: "입금 맞춤", tone: "good" },
} as const;

export function TripRow({ trip, statements, prefix = "" }: {
  trip: LedgerTrip;
  statements: Map<number, LedgerStatement>;
  prefix?: string;
}) {
  const status = tripStatusText[getTripStatus(trip, statements)];
  return (
    <LedgerRow
      to={`/freight/trips/${trip.trip_id}`}
      title={`${prefix}${trip.origin} → ${trip.destination}`}
      amount={formatWon(tripTotal(trip))}
      detail={`${formatDay(trip.trip_date)} · ${trip.party.name}`}
      status={status.label}
      tone={status.tone}
    />
  );
}

export function PaymentRow({ payment, partyName, prefix = "" }: {
  payment: { paid_on: string; payer_name: string | null; amount: number; unmatched: number };
  partyName: string;
  prefix?: string;
}) {
  const isMatched = payment.unmatched <= 0;
  const status = isMatched
    ? "맞춤"
    : payment.unmatched === payment.amount ? "맞추기 전" : `${formatWon(payment.unmatched)} 남음`;
  return (
    <LedgerRow
      title={`${prefix}${partyName}`}
      amount={formatWon(payment.amount)}
      detail={formatDay(payment.paid_on) + (payment.payer_name ? ` · 보낸 사람 ${payment.payer_name}` : "")}
      status={status}
      tone={isMatched ? "good" : "warn"}
    />
  );
}

export function UnpaidRow({ item, today }: { item: UnpaidItem; today: string }) {
  const days = daysSince(item.date, today);
  return (
    <LedgerRow
      to={item.to}
      title={item.title}
      amount={formatWon(item.amount)}
      detail={`${formatDay(item.date)} · ${item.partyName}`}
      status={`${days}일 지남`}
      tone={days >= OVERDUE_DAYS ? "warn" : "plain"}
    />
  );
}

export function TabLink({ to, isActive, children }: { to: string; isActive: boolean; children: ReactNode }) {
  return (
    <Link
      to={to}
      preventScrollReset
      aria-current={isActive ? "page" : undefined}
      className={cn(
        "flex min-h-12 items-center justify-center rounded-xl border-2 border-[#0B5F3F] bg-white px-2 text-base font-semibold text-[#0B5F3F]",
        isActive && "bg-[#0B5F3F] text-white"
      )}
    >
      {children}
    </Link>
  );
}

export function EmptyText({ children }: { children: ReactNode }) {
  return <p className="px-1 py-6 text-center">{children}</p>;
}

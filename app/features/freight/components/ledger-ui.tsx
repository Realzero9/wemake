import type { ReactNode } from "react";
import { Link } from "react-router";
import { cn } from "~/lib/utils";
import { getExpenseLabel } from "../constants";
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

export function SummaryLine({
  label,
  amount,
  strong = false,
  tone,
}: {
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

// 좁은 화면에서는 줄로 쌓고, 넓은 화면에서는 옆으로 나란히 놓는다.
export function SummaryCard({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <Card className="lg:px-6 lg:py-5">
      {title && <h2 className="mb-1 font-bold">{title}</h2>}
      <div className="lg:grid lg:auto-cols-fr lg:grid-flow-col lg:gap-6 lg:[&>div]:flex-col lg:[&>div]:justify-start lg:[&>div]:gap-0 lg:[&>div>span:last-child]:text-2xl">
        {children}
      </div>
    </Card>
  );
}

export function LedgerRow({
  to,
  title,
  amount,
  detail,
  status,
  tone = "plain",
}: {
  to?: string;
  title: string;
  amount: string;
  detail: string;
  status?: string;
  tone?: Tone;
}) {
  // 화면이 아니라 이 줄이 놓인 칸의 너비(@container)를 보고 두 줄 또는 한 줄로 바꾼다.
  const content = (
    <span className="grid grid-cols-[1fr_auto] gap-x-3 @2xl:grid-cols-[1fr_1fr_7rem_8rem] @2xl:items-center">
      <span className="font-bold">{title}</span>
      <span className="text-right font-bold whitespace-nowrap tabular-nums @2xl:order-last">{amount}</span>
      <span className="text-base text-[#46554D]">{detail}</span>
      <span className={cn("text-right text-base font-semibold whitespace-nowrap", toneClass[tone])}>
        {status}
      </span>
    </span>
  );
  const className = "@container block rounded-2xl border border-[#B9C4BE] bg-white px-4 py-3";
  return to ? (
    <Link to={to} className={cn(className, "hover:border-[#0B5F3F]")}>
      {content}
    </Link>
  ) : (
    <div className={className}>{content}</div>
  );
}

export function RowList({ children }: { children: ReactNode }) {
  return <div className="space-y-4 lg:space-y-2">{children}</div>;
}

const tripStatusText = {
  unpaid: { label: "입금 전", tone: "plain" },
  partial: { label: "일부 미수", tone: "warn" },
  overpaid: { label: "더 받음", tone: "warn" },
  settled: { label: "입금 맞춤", tone: "good" },
} as const;

export function TripRow({
  trip,
  statements,
  prefix = "",
}: {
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

export function PaymentRow({
  payment,
  partyName,
  prefix = "",
}: {
  payment: {
    payment_id: number;
    paid_on: string;
    payer_name: string | null;
    amount: number;
    unmatched: number;
  };
  partyName: string;
  prefix?: string;
}) {
  const isMatched = payment.unmatched <= 0;
  const status = isMatched
    ? "맞춤"
    : payment.unmatched === payment.amount
      ? "맞추기 전"
      : `${formatWon(payment.unmatched)} 남음`;
  return (
    <LedgerRow
      to={
        payment.unmatched > 0
          ? `/freight/payments/${payment.payment_id}/match`
          : `/freight/payments/${payment.payment_id}`
      }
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
        "flex min-h-12 items-center justify-center rounded-xl border-2 border-[#0B5F3F] bg-white px-2 lg:px-5 text-base font-semibold text-[#0B5F3F]",
        isActive && "bg-[#0B5F3F] text-white",
      )}
    >
      {children}
    </Link>
  );
}

export function EmptyText({ children }: { children: ReactNode }) {
  return <p className="px-1 py-6 text-center">{children}</p>;
}

export function ExpenseRow({
  expense,
  prefix = "",
}: {
  expense: {
    expense_id: number;
    spent_on: string;
    category: string;
    amount: number;
    vendor: string | null;
    memo: string | null;
  };
  prefix?: string;
}) {
  return (
    <LedgerRow
      to={`/freight/expenses/${expense.expense_id}`}
      title={`${prefix}${getExpenseLabel(expense.category)}`}
      amount={`-${formatWon(expense.amount)}`}
      detail={[formatDay(expense.spent_on), expense.vendor, expense.memo].filter(Boolean).join(" · ")}
    />
  );
}

export function Notice({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="rounded-2xl bg-[#14201A] px-4 py-3 text-white">
      {children}
    </p>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="px-1 font-semibold text-[#A23809]">
      {children}
    </p>
  );
}

// 맞추기를 푼 뒤 무엇이 달라졌는지 알려준다.
export function ReleasedNotice() {
  return (
    <div role="status" className="rounded-2xl border-2 border-[#0B5F3F] bg-white p-4">
      <p className="text-xl font-bold text-[#0B5F3F]">맞추기를 풀었어요</p>
      <p>
        운송은 다시 못 받은 돈이 되고, 입금은 맞추기 전으로 돌아갔어요. 적어둔 운송과 입금은 그대로 있어요.
      </p>
    </div>
  );
}

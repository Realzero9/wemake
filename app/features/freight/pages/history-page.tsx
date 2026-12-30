import type { Route } from "./+types/history-page";
import { getLoggedInUserId } from "~/features/users/queries";
import { makeSSRClient } from "~/supa-client";
import {
  EmptyText,
  LedgerRow,
  PaymentRow,
  RowList,
  SummaryCard,
  SummaryLine,
  TabLink,
  TripRow,
  UnpaidRow,
} from "../components/ledger-ui";
import { EXPENSE_CATEGORIES } from "../constants";
import {
  daysSince,
  formatDay,
  formatMonth,
  formatWon,
  getUnpaidItems,
  isMonth,
  OVERDUE_DAYS,
  shiftMonth,
  sum,
  today,
} from "../ledger";
import { getExpenses, getParties, getPayments, getStatements, getTrips } from "../queries";

export const meta: Route.MetaFunction = () => [{ title: "운송 내역 | The NamYoon" }];

const views = [
  { value: "all", label: "전체" },
  { value: "trips", label: "운송" },
  { value: "parties", label: "목상별" },
  { value: "unpaid", label: "미수금" },
] as const;

const notices: Record<string, string> = {
  saved: "저장했어요.",
  updated: "고쳤어요.",
  deleted: "지웠어요.",
};

export const loader = async ({ request }: Route.LoaderArgs) => {
  const { client } = makeSSRClient(request);
  await getLoggedInUserId(client);
  const { searchParams } = new URL(request.url);
  const view = views.find(({ value }) => value === searchParams.get("view"))?.value ?? "all";
  const monthParam = searchParams.get("month");
  const currentDay = today();
  // month=all 이면 전체 기간, 없거나 잘못된 값이면 이번 달
  const month = monthParam === "all" ? null : isMonth(monthParam) ? monthParam : currentDay.slice(0, 7);
  const notice = notices[searchParams.get("notice") ?? ""] ?? null;
  const needsMonth = view === "all" || view === "trips";

  const [trips, statements, parties, payments, expenses] = await Promise.all([
    getTrips(client, needsMonth ? { month } : { onlyUnbilled: true }),
    getStatements(client),
    getParties(client),
    view === "trips" || view === "parties" ? [] : getPayments(client, view === "all" ? { month } : {}),
    view === "all" ? getExpenses(client, { month }) : [],
  ]);
  return { view, month, notice, currentDay, trips, statements, parties, payments, expenses };
};

export default function HistoryPage({ loaderData }: Route.ComponentProps) {
  const { view, month, notice, currentDay, trips, statements, parties, payments, expenses } = loaderData;
  const statementsById = new Map(statements.map((statement) => [statement.statement_id, statement]));
  const partyNames = new Map(parties.map((party) => [party.party_id, party.name]));
  const monthQuery = month ?? "all";
  const linkTo = (nextView: string, nextMonth = monthQuery) =>
    `/freight/history?view=${nextView}&month=${nextMonth}`;
  const hasMonth = view === "all" || view === "trips";
  const unpaid = hasMonth ? [] : getUnpaidItems(trips, statements, partyNames);
  const overdue = unpaid.filter((item) => daysSince(item.date, currentDay) >= OVERDUE_DAYS);
  const unmatched = sum(payments, (payment) => Math.max(0, payment.unmatched));
  const fare = sum(trips, (trip) => trip.fare);
  const expenseTotal = sum(expenses, (expense) => expense.amount);

  const entries =
    view !== "all"
      ? []
      : [
          ...trips.map((trip) => ({
            key: `trip-${trip.trip_id}`,
            date: trip.trip_date,
            row: <TripRow trip={trip} statements={statementsById} prefix="운송 " />,
          })),
          ...payments.map((payment) => ({
            key: `payment-${payment.payment_id}`,
            date: payment.paid_on,
            row: (
              <PaymentRow
                payment={payment}
                partyName={partyNames.get(payment.party_id) ?? ""}
                prefix="입금 "
              />
            ),
          })),
          ...expenses.map((expense) => ({
            key: `expense-${expense.expense_id}`,
            date: expense.spent_on,
            row: (
              <LedgerRow
                title={`비용 ${EXPENSE_CATEGORIES[expense.category] ?? "기타"}`}
                amount={`-${formatWon(expense.amount)}`}
                detail={[formatDay(expense.spent_on), expense.vendor, expense.memo]
                  .filter(Boolean)
                  .join(" · ")}
              />
            ),
          })),
        ].sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div className="space-y-4">
      <h1 className="px-1 text-2xl font-bold">내역</h1>
      {notice && (
        <p role="status" className="rounded-2xl bg-[#14201A] px-4 py-3 text-white">
          {notice}
        </p>
      )}
      <div className="space-y-4 xl:flex xl:items-center xl:justify-between xl:space-y-0">
        <nav aria-label="내역 종류" className="grid grid-cols-4 gap-2 lg:max-w-xl">
          {views.map(({ value, label }) => (
            <TabLink key={value} to={linkTo(value)} isActive={value === view}>
              {label}
            </TabLink>
          ))}
        </nav>
        {hasMonth && (
          <nav aria-label="기간" className="flex items-center gap-2 lg:max-w-xl">
            {month && (
              <TabLink to={linkTo(view, shiftMonth(month, -1))} isActive={false}>
                이전
              </TabLink>
            )}
            <strong className="flex-1 text-center xl:min-w-36">
              {month ? formatMonth(month) : "전체 기간"}
            </strong>
            {month && (
              <TabLink to={linkTo(view, shiftMonth(month, 1))} isActive={false}>
                다음
              </TabLink>
            )}
            {month ? (
              <TabLink to={linkTo(view, "all")} isActive={false}>
                전체 기간
              </TabLink>
            ) : (
              <TabLink to={linkTo(view, currentDay.slice(0, 7))} isActive={false}>
                이번 달
              </TabLink>
            )}
          </nav>
        )}
      </div>

      {view === "all" && (
        <>
          <SummaryCard>
            <SummaryLine label={`운송료 ${trips.length}건`} amount={fare} />
            <SummaryLine label={`비용 ${expenses.length}건`} amount={expenseTotal} />
            <SummaryLine label="운송료에서 비용을 뺀 돈" amount={fare - expenseTotal} strong />
            <SummaryLine label="통장에 들어온 돈" amount={sum(payments, (payment) => payment.amount)} />
          </SummaryCard>
          <RowList>
            {entries.map((entry) => (
              <div key={entry.key}>{entry.row}</div>
            ))}
          </RowList>
          {entries.length === 0 && <EmptyText>이 기간에는 내역이 없어요.</EmptyText>}
        </>
      )}

      {view === "trips" && (
        <>
          <RowList>
            {trips.map((trip) => (
              <TripRow key={trip.trip_id} trip={trip} statements={statementsById} />
            ))}
          </RowList>
          {trips.length === 0 && <EmptyText>이 기간에는 운송이 없어요.</EmptyText>}
        </>
      )}

      {view === "parties" && (
        <>
          <RowList>
            {parties.map((party) => {
              const owed = sum(
                unpaid.filter((item) => item.partyId === party.party_id),
                (item) => item.amount,
              );
              return (
                <LedgerRow
                  key={party.party_id}
                  to={`/freight/parties/${party.party_id}`}
                  title={party.name}
                  amount={formatWon(owed)}
                  detail="누르면 자세히 보여요"
                  status={owed > 0 ? "못 받은 돈" : "못 받은 돈 없음"}
                  tone={owed > 0 ? "warn" : "good"}
                />
              );
            })}
          </RowList>
          {parties.length === 0 && <EmptyText>아직 목상이 없어요. 운송을 적으면 자동으로 생겨요.</EmptyText>}
        </>
      )}

      {view === "unpaid" && (
        <>
          <SummaryCard>
            <SummaryLine
              label={`못 받은 돈 ${unpaid.length}건`}
              amount={sum(unpaid, (item) => item.amount)}
              strong
              tone={unpaid.length > 0 ? "warn" : "good"}
            />
            <SummaryLine
              label={`그중 ${OVERDUE_DAYS}일 넘은 것 ${overdue.length}건`}
              amount={sum(overdue, (item) => item.amount)}
            />
            {unmatched > 0 && <SummaryLine label="아직 맞추지 않은 입금" amount={unmatched} />}
          </SummaryCard>
          <RowList>
            {unpaid.map((item) => (
              <UnpaidRow key={item.key} item={item} today={currentDay} />
            ))}
          </RowList>
          {unpaid.length === 0 && <EmptyText>못 받은 돈이 없어요.</EmptyText>}
        </>
      )}
    </div>
  );
}

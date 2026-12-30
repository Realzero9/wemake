import { data as respond } from "react-router";
import { z } from "zod";
import type { Route } from "./+types/party-page";
import { getLoggedInUserId } from "~/features/users/queries";
import { makeSSRClient } from "~/supa-client";
import {
  EmptyText,
  PaymentRow,
  RowList,
  SummaryCard,
  SummaryLine,
  TripRow,
  UnpaidRow,
} from "../components/ledger-ui";
import { getUnpaidItems, sum, today, tripTotal } from "../ledger";
import { getParties, getPayments, getStatements, getTrips } from "../queries";

export const meta: Route.MetaFunction = () => [{ title: "목상별 내역 | The NamYoon" }];

const paramsSchema = z.object({ partyId: z.coerce.number().int().positive() });

export const loader = async ({ request, params }: Route.LoaderArgs) => {
  const { client } = makeSSRClient(request);
  await getLoggedInUserId(client);
  const parsed = paramsSchema.safeParse(params);
  if (!parsed.success) throw respond(null, { status: 404 });
  const { partyId } = parsed.data;
  const [parties, trips, statements, payments] = await Promise.all([
    getParties(client),
    getTrips(client, { partyId }),
    getStatements(client, { partyId }),
    getPayments(client, { partyId }),
  ]);
  const party = parties.find((candidate) => candidate.party_id === partyId);
  if (!party) throw respond(null, { status: 404 });
  return { party, trips, statements, payments, currentDay: today() };
};

export default function PartyPage({ loaderData }: Route.ComponentProps) {
  const { party, trips, statements, payments, currentDay } = loaderData;
  const statementsById = new Map(statements.map((statement) => [statement.statement_id, statement]));
  const unpaid = getUnpaidItems(trips, statements, new Map([[party.party_id, party.name]]));
  const adjusted = sum(statements, (statement) => statement.adjusted);
  const overpaid = sum(statements, (statement) => Math.max(0, -statement.balance));
  const unmatched = sum(payments, (payment) => Math.max(0, payment.unmatched));
  return (
    <div className="space-y-4">
      <h1 className="px-1 text-2xl font-bold">{party.name}</h1>
      <SummaryCard>
        <SummaryLine
          label={`청구할 돈 (운송 ${trips.length}건)`}
          amount={sum(trips, tripTotal) + sum(statements, (statement) => statement.vat_amount)}
        />
        <SummaryLine label="맞춘 입금" amount={sum(statements, (statement) => statement.paid)} />
        {adjusted !== 0 && <SummaryLine label="빼고 받은 돈" amount={adjusted} />}
        {overpaid > 0 && <SummaryLine label="더 받은 돈" amount={overpaid} tone="warn" />}
        <SummaryLine
          label="못 받은 돈"
          amount={sum(unpaid, (item) => item.amount)}
          strong
          tone={unpaid.length > 0 ? "warn" : "good"}
        />
        {unmatched > 0 && <SummaryLine label="아직 맞추지 않은 입금" amount={unmatched} />}
      </SummaryCard>
      <div className="space-y-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-8 lg:space-y-0">
        <section className="space-y-4">
          <h2 className="px-1 pt-2 text-xl font-semibold">못 받은 돈</h2>
          <RowList>
            {unpaid.map((item) => (
              <UnpaidRow key={item.key} item={item} today={currentDay} />
            ))}
          </RowList>
          {unpaid.length === 0 && <EmptyText>못 받은 돈이 없어요.</EmptyText>}
        </section>
        <section className="space-y-4">
          <h2 className="px-1 pt-2 text-xl font-semibold">운송</h2>
          <RowList>
            {trips.map((trip) => (
              <TripRow key={trip.trip_id} trip={trip} statements={statementsById} />
            ))}
          </RowList>
          {trips.length === 0 && <EmptyText>운송이 없어요.</EmptyText>}
        </section>
        <section className="space-y-4 lg:col-span-2">
          <h2 className="px-1 pt-2 text-xl font-semibold">입금</h2>
          <RowList>
            {payments.map((payment) => (
              <PaymentRow key={payment.payment_id} payment={payment} partyName={party.name} />
            ))}
          </RowList>
          {payments.length === 0 && <EmptyText>입금이 없어요.</EmptyText>}
        </section>
      </div>
    </div>
  );
}

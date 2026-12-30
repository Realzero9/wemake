import { data as respond, redirect } from "react-router";
import { z } from "zod";
import type { Route } from "./+types/trip-page";
import { getLoggedInUserId } from "~/features/users/queries";
import { makeSSRClient } from "~/supa-client";
import { ErrorText, ReleasedNotice, SummaryCard, SummaryLine } from "../components/ledger-ui";
import { ConfirmButton } from "../components/form-fields";
import { TripForm } from "../components/trip-form";
import { getReleaseDetail, RELEASE_PROMPT } from "../constants";
import { deleteTrip, releaseStatement, updateTrip } from "../mutations";
import { getParties, getStatements, getTripById } from "../queries";
import { tripFormSchema } from "../schema";

export const meta: Route.MetaFunction = () => [{ title: "운송 고치기 | The NamYoon" }];

const paramsSchema = z.object({ tripId: z.coerce.number().int().positive() });

const getTripOr404 = async (client: Parameters<typeof getTripById>[0], params: unknown) => {
  const parsed = paramsSchema.safeParse(params);
  const trip = parsed.success ? await getTripById(client, parsed.data) : null;
  if (!trip) throw respond(null, { status: 404 });
  return trip;
};

export const loader = async ({ request, params }: Route.LoaderArgs) => {
  const { client } = makeSSRClient(request);
  await getLoggedInUserId(client);
  const trip = await getTripOr404(client, params);
  const [parties, statements] = await Promise.all([
    getParties(client),
    trip.statement_id === null ? [] : getStatements(client, { partyId: trip.party_id }),
  ]);
  return {
    trip,
    isReleased: new URL(request.url).searchParams.get("notice") === "released",
    partyNames: parties.map((party) => party.name),
    statement: statements.find((statement) => statement.statement_id === trip.statement_id) ?? null,
  };
};

const MATCHED_MESSAGE = "입금과 맞춘 운송이라 목상을 바꾸거나 지울 수 없어요. 맞추기를 먼저 풀어 주세요.";
const MISSING_MESSAGE = "이미 지워진 운송이에요.";

export const action = async ({ request, params }: Route.ActionArgs) => {
  const { client } = makeSSRClient(request);
  await getLoggedInUserId(client);
  const trip = await getTripOr404(client, params);
  const tripId = trip.trip_id;
  const formData = await request.formData();

  if (formData.get("intent") === "delete") {
    const result = await deleteTrip(client, { tripId });
    if (result === "matched") return { message: MATCHED_MESSAGE };
    return redirect(`/freight/history?view=trips&month=${trip.trip_date.slice(0, 7)}&notice=deleted`);
  }

  if (formData.get("intent") === "release") {
    if (trip.statement_id !== null) await releaseStatement(client, { statementId: trip.statement_id });
    return redirect(`/freight/trips/${tripId}?notice=released`);
  }

  const { success, data, error } = tripFormSchema.safeParse(Object.fromEntries(formData));
  if (!success) return { fieldErrors: error.flatten().fieldErrors };
  const result = await updateTrip(client, { tripId, data, keepParty: data.partyName === trip.party.name });
  if (result === "matched") return { message: MATCHED_MESSAGE };
  if (result === "missing") return { message: MISSING_MESSAGE };
  return redirect(`/freight/history?view=trips&month=${data.tripDate.slice(0, 7)}&notice=updated`);
};

export default function TripPage({ loaderData, actionData }: Route.ComponentProps) {
  const { trip, statement, partyNames, isReleased } = loaderData;
  const isMatched = trip.statement_id !== null;
  const isPerTon = trip.price_type === "per_ton";
  const price = isPerTon ? (trip.unit_price ?? 0) : trip.fare;
  return (
    <div className="space-y-4 lg:max-w-4xl">
      {isReleased && !isMatched && <ReleasedNotice />}
      <h1 className="px-1 text-2xl font-bold">
        {trip.origin} → {trip.destination}
      </h1>
      {statement && (
        <SummaryCard title={statement.title}>
          <SummaryLine label="청구한 돈" amount={statement.billed} />
          <SummaryLine label="받은 돈" amount={statement.paid} />
          {statement.adjusted !== 0 && <SummaryLine label="빼고 받은 돈" amount={statement.adjusted} />}
          <SummaryLine
            label={statement.balance < 0 ? "더 받은 돈" : "못 받은 돈"}
            amount={Math.abs(statement.balance)}
            strong
            tone={statement.balance === 0 ? "good" : "warn"}
          />
        </SummaryCard>
      )}
      {isMatched && (
        <p className="px-1">
          청구 묶음에 들어 있는 운송이에요. 금액을 고치면 못 받은 돈을 다시 계산하지만, 부가세는 바뀌지
          않아요.
        </p>
      )}
      {actionData && "message" in actionData && <ErrorText>{actionData.message}</ErrorText>}
      <TripForm
        key={`${trip.trip_id}-${trip.statement_id}`}
        initialValues={{
          tripDate: trip.trip_date,
          partyName: trip.party.name,
          origin: trip.origin,
          destination: trip.destination,
          priceType: isPerTon ? "per_ton" : "fixed",
          weightTon: trip.weight_ton === null ? "" : String(trip.weight_ton),
          price: price.toLocaleString("ko-KR"),
          weighingFee: trip.weighing_fee ? trip.weighing_fee.toLocaleString("ko-KR") : "",
          memo: trip.memo ?? "",
        }}
        partyNames={partyNames}
        fieldErrors={actionData && "fieldErrors" in actionData ? actionData.fieldErrors : undefined}
        isPartyLocked={isMatched}
        submitLabel="고친 내용 저장"
      />
      {isMatched ? (
        <ConfirmButton
          key="release"
          intent="release"
          {...RELEASE_PROMPT}
          detail={getReleaseDetail({ isShared: true, adjusted: statement?.adjusted ?? 0 })}
        />
      ) : (
        <ConfirmButton
          key="delete"
          intent="delete"
          label="지우기"
          question="이 운송을 지울까요?"
          confirmLabel="네, 지울게요"
        />
      )}
    </div>
  );
}

import { useState } from "react";
import { data as respond, Form, Link, redirect } from "react-router";
import { z } from "zod";
import type { Route } from "./+types/match-payment-page";
import { getLoggedInUserId } from "~/features/users/queries";
import { makeSSRClient } from "~/supa-client";
import { ChoiceField, useIsSubmitting } from "../components/form-fields";
import { Card, EmptyText, ErrorText, SummaryLine } from "../components/ledger-ui";
import type { Remainder } from "../constants";
import {
  formatDay,
  formatWon,
  getMatchCandidates,
  getMatchTotal,
  getVat,
  ROUNDING_LIMIT,
  suggestMatch,
  sum,
} from "../ledger";
import { matchPayment } from "../mutations";
import { getPaymentById, getStatements, getTrips } from "../queries";
import { matchFormSchema } from "../schema";

export const meta: Route.MetaFunction = () => [{ title: "입금 맞추기 | The NamYoon" }];

const paramsSchema = z.object({ paymentId: z.coerce.number().int().positive() });

export const loader = async ({ request, params }: Route.LoaderArgs) => {
  const { client } = makeSSRClient(request);
  await getLoggedInUserId(client);
  const parsed = paramsSchema.safeParse(params);
  const payment = parsed.success ? await getPaymentById(client, parsed.data) : null;
  if (!payment) throw respond(null, { status: 404 });
  if (payment.unmatched <= 0) throw redirect(`/freight/payments/${payment.payment_id}`);
  const [trips, statements] = await Promise.all([
    getTrips(client, { partyId: payment.party_id, onlyUnbilled: true }),
    getStatements(client, { partyId: payment.party_id }),
  ]);
  const candidates = getMatchCandidates(trips, statements);
  return { payment, candidates, suggestion: suggestMatch(candidates, payment.unmatched) };
};

export const action = async ({ request, params }: Route.ActionArgs) => {
  const { client } = makeSSRClient(request);
  await getLoggedInUserId(client);
  const parsed = paramsSchema.safeParse(params);
  if (!parsed.success) throw respond(null, { status: 404 });
  const formData = await request.formData();
  const { success, data } = matchFormSchema.safeParse({
    ...Object.fromEntries(formData),
    picks: formData.getAll("picks"),
  });
  if (!success) return { message: "맞출 운송을 골라 주세요." };
  const message = await matchPayment(client, { paymentId: parsed.data.paymentId, data });
  if (message) return { message };
  return redirect(`/freight/payments/${parsed.data.paymentId}?notice=matched`);
};

interface Choice {
  remainder: Remainder;
  label: string;
}

const getChoices = (difference: number): Choice[] => {
  if (difference === 0) return [{ remainder: "exact", label: "이대로 맞추기" }];
  const choices: Choice[] =
    Math.abs(difference) <= ROUNDING_LIMIT ? [{ remainder: "round", label: "몇 원 차이로 보고 맞추기" }] : [];
  if (difference < 0) return [...choices, { remainder: "carry", label: "남은 입금은 다음에 맞추기" }];
  return [
    ...choices,
    { remainder: "unpaid", label: "덜 받았어요. 못 받은 돈으로 남기기" },
    { remainder: "forklift", label: "지게차비를 빼고 받았어요" },
    { remainder: "repair", label: "수리비를 빼고 받았어요" },
    { remainder: "other", label: "다른 이유로 빼고 받았어요" },
  ];
};

export default function MatchPaymentPage({ loaderData, actionData }: Route.ComponentProps) {
  const { payment, candidates, suggestion } = loaderData;
  const [pickedKeys, setPickedKeys] = useState<string[]>(suggestion?.keys ?? []);
  const [withVat, setWithVat] = useState(suggestion?.withVat ?? false);
  const isSubmitting = useIsSubmitting();
  const picked = candidates.filter((candidate) => pickedKeys.includes(candidate.key));
  const total = getMatchTotal(picked, withVat);
  const difference = total - payment.unmatched;

  return (
    <div className="space-y-4">
      <h1 className="px-1 text-2xl font-bold">입금 맞추기</h1>
      <Card>
        <p className="flex justify-between gap-3 text-2xl font-bold">
          <span>{payment.party.name}</span>
          <span className="whitespace-nowrap tabular-nums">{formatWon(payment.unmatched)}</span>
        </p>
        <p className="text-[#46554D]">
          {formatDay(payment.paid_on)} 입금
          {payment.unmatched !== payment.amount && ` ${formatWon(payment.amount)} 중 남은 돈`}
        </p>
        {candidates.length > 0 && (
          <p className="mt-1 font-semibold text-[#0B5F3F]">
            {suggestion
              ? "금액에 맞는 운송을 미리 골라 두었어요. 맞는지 확인해 주세요."
              : "딱 맞는 조합이 없어요. 이 돈에 들어 있는 운송을 골라 주세요."}
          </p>
        )}
      </Card>
      {candidates.length === 0 ? (
        <EmptyText>
          이 목상에게 받을 운송이 없어요. 운송을 먼저 적거나, 입금의 목상 이름을 확인해 주세요.
        </EmptyText>
      ) : (
        <Form method="post" className="space-y-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-8 lg:space-y-0">
          <div className="space-y-4">
            <ChoiceField
              name="withVat"
              value={withVat ? "yes" : "no"}
              onValueChange={(value) => setWithVat(value === "yes")}
              label="부가세"
              options={[
                ["no", "부가세 없음"],
                ["yes", "부가세 넣음"],
              ]}
            />
            <Card className="divide-y divide-[#DCE2DE] py-0">
              {candidates.map((candidate) => (
                <label key={candidate.key} className="flex min-h-18 cursor-pointer items-center gap-3 py-2">
                  <input
                    type="checkbox"
                    name="picks"
                    value={candidate.key}
                    checked={pickedKeys.includes(candidate.key)}
                    onChange={() =>
                      setPickedKeys((previous) =>
                        previous.includes(candidate.key)
                          ? previous.filter((key) => key !== candidate.key)
                          : [...previous, candidate.key],
                      )
                    }
                    className="size-7 shrink-0 accent-[#0B5F3F]"
                  />
                  <span className="flex-1">
                    <span className="block font-semibold">{candidate.title}</span>
                    <span className="block text-base text-[#46554D]">
                      {formatDay(candidate.date)}
                      {candidate.fare > 0 && candidate.extra > 0 && " · 계근비 포함"}
                    </span>
                  </span>
                  <span className="font-semibold whitespace-nowrap tabular-nums">
                    {formatWon(candidate.fare + candidate.extra)}
                  </span>
                </label>
              ))}
            </Card>
          </div>
          <div className="space-y-4 lg:sticky lg:top-24">
            <Card>
              <SummaryLine label="고른 합계" amount={getMatchTotal(picked, false)} />
              {withVat && <SummaryLine label="부가세" amount={sum(picked, getVat)} />}
              <SummaryLine label="들어온 돈" amount={payment.unmatched} />
              {picked.length > 0 && (
                <SummaryLine
                  label={difference === 0 ? "딱 맞아요" : difference > 0 ? "덜 들어온 돈" : "더 들어온 돈"}
                  amount={Math.abs(difference)}
                  strong
                  tone={difference === 0 ? "good" : "warn"}
                />
              )}
            </Card>
            {actionData?.message && <ErrorText>{actionData.message}</ErrorText>}
            <input type="hidden" name="expectedTotal" value={total} />
            {picked.length === 0 ? (
              <p className="px-1">맞출 운송을 골라 주세요.</p>
            ) : (
              getChoices(difference).map(({ remainder, label }) => (
                <button
                  key={remainder}
                  type="submit"
                  name="remainder"
                  value={remainder}
                  disabled={isSubmitting}
                  className="min-h-16 w-full rounded-2xl bg-[#F7C600] px-3 text-xl font-bold disabled:opacity-60"
                >
                  {label}
                </button>
              ))
            )}
          </div>
        </Form>
      )}
      <Link
        to={`/freight/payments/${payment.payment_id}?edit=yes`}
        className="flex min-h-13 items-center justify-center font-semibold text-[#0B5F3F]"
      >
        입금 내용 고치기
      </Link>
    </div>
  );
}

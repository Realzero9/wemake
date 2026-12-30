import { redirect } from "react-router";
import type { Route } from "./+types/new-trip-page";
import { getLoggedInUserId } from "~/features/users/queries";
import { makeSSRClient } from "~/supa-client";
import { TripForm } from "../components/trip-form";
import { today } from "../ledger";
import { createTrip, hasSameTrip } from "../mutations";
import { getParties } from "../queries";
import { tripFormSchema } from "../schema";

export const meta: Route.MetaFunction = () => [{ title: "운송 기록하기 | The NamYoon" }];

export const loader = async ({ request }: Route.LoaderArgs) => {
  const { client } = makeSSRClient(request);
  await getLoggedInUserId(client);
  const parties = await getParties(client);
  return { today: today(), partyNames: parties.map((party) => party.name) };
};

export const action = async ({ request }: Route.ActionArgs) => {
  const { client } = makeSSRClient(request);
  await getLoggedInUserId(client);
  const formData = await request.formData();
  const { success, data, error } = tripFormSchema.safeParse(Object.fromEntries(formData));
  if (!success) return { fieldErrors: error.flatten().fieldErrors, isDuplicate: false };
  if (formData.get("confirmDuplicate") !== "yes" && (await hasSameTrip(client, data))) {
    return { fieldErrors: undefined, isDuplicate: true };
  }
  await createTrip(client, data);
  return redirect(`/freight/history?view=trips&month=${data.tripDate.slice(0, 7)}&notice=saved`);
};

export default function NewTripPage({ loaderData, actionData }: Route.ComponentProps) {
  return (
    <div className="space-y-4 lg:max-w-4xl">
      <h1 className="px-1 text-2xl font-bold">운송 기록하기</h1>
      <TripForm
        initialValues={{
          tripDate: loaderData.today,
          partyName: "",
          origin: "",
          destination: "",
          priceType: "per_ton",
          weightTon: "",
          price: "",
          weighingFee: "",
          memo: "",
        }}
        partyNames={loaderData.partyNames}
        fieldErrors={actionData?.fieldErrors}
        isDuplicate={actionData?.isDuplicate}
        submitLabel="저장"
      />
    </div>
  );
}

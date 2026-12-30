import { Form } from "react-router";
import { calculateFare, formatWon } from "../ledger";
import type { TripFieldErrors } from "../schema";
import {
  ChoiceField,
  DuplicateWarning,
  PartyField,
  SaveButton,
  TextField,
  toAmount,
  useFormFields,
} from "./form-fields";

export interface TripFormValues {
  tripDate: string;
  partyName: string;
  origin: string;
  destination: string;
  priceType: string;
  weightTon: string;
  price: string;
  weighingFee: string;
  memo: string;
}

interface TripFormProps {
  initialValues: TripFormValues;
  partyNames: string[];
  fieldErrors?: TripFieldErrors;
  isPartyLocked?: boolean;
  isDuplicate?: boolean;
  submitLabel: string;
}

export function TripForm({
  initialValues,
  partyNames,
  fieldErrors,
  isPartyLocked = false,
  isDuplicate = false,
  submitLabel,
}: TripFormProps) {
  const { values, getField } = useFormFields(initialValues, fieldErrors);
  const isPerTon = values.priceType === "per_ton";
  const price = toAmount(values.price);
  const fare = isPerTon ? calculateFare(Number(values.weightTon) || 0, price) : price;

  return (
    <Form method="post" className="space-y-4">
      <div className="space-y-3 rounded-2xl bg-white p-4 lg:grid lg:grid-cols-2 lg:gap-x-8 lg:gap-y-4 lg:space-y-0 lg:p-6">
        <ChoiceField
          {...getField("priceType")}
          label="운임 방식"
          options={[
            ["per_ton", "톤당 단가"],
            ["fixed", "정한 금액"],
          ]}
        />
        <TextField {...getField("tripDate")} label="날짜" type="date" required />
        <PartyField
          {...getField("partyName")}
          label="목상"
          partyNames={partyNames}
          readOnly={isPartyLocked}
        />
        <TextField {...getField("origin")} label="출발" required maxLength={60} />
        <TextField {...getField("destination")} label="도착" required maxLength={60} />
        <TextField
          {...getField("weightTon")}
          label="중량(톤)"
          inputMode="decimal"
          required={isPerTon}
          placeholder={isPerTon ? "예: 20.5" : "없으면 비워두기"}
        />
        <TextField {...getField("price")} label={isPerTon ? "톤당 단가" : "금액"} isMoney required />
        <TextField {...getField("weighingFee")} label="계근비" isMoney placeholder="없으면 비워두기" />
        <TextField {...getField("memo")} label="메모" maxLength={500} placeholder="없으면 비워두기" />
        <p className="flex items-baseline justify-between border-t border-[#DCE2DE] pt-3 font-semibold lg:col-span-2">
          운송료 <output className="text-2xl font-bold tabular-nums">{formatWon(fare)}</output>
        </p>
      </div>
      {isDuplicate && <DuplicateWarning kind="운송이" />}
      <SaveButton label={submitLabel} />
    </Form>
  );
}

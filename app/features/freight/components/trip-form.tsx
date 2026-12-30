import { useState } from "react";
import { Form, useNavigation } from "react-router";
import { calculateFare, formatWon } from "../ledger";
import type { TripFieldErrors } from "../schema";

export interface TripFormValues {
  tripDate: string;
  partyName: string;
  origin: string;
  destination: string;
  priceType: "per_ton" | "fixed";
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

const inputClass =
  "h-13 w-full min-w-0 rounded-xl border-2 border-[#7C8B83] bg-white px-3 text-lg text-[#14201A] read-only:bg-[#EEF1EF] focus-visible:outline-3 focus-visible:outline-[#1D5FD1]";

const withCommas = (value: string) => {
  const digits = value.replace(/\D/g, "");
  return digits ? Number(digits).toLocaleString("ko-KR") : "";
};

export function TripForm({
  initialValues,
  partyNames,
  fieldErrors,
  isPartyLocked = false,
  isDuplicate = false,
  submitLabel,
}: TripFormProps) {
  const [values, setValues] = useState(initialValues);
  const navigation = useNavigation();
  const isSubmitting = navigation.state !== "idle" && navigation.formMethod === "POST";
  const isPerTon = values.priceType === "per_ton";
  const price = Number(values.price.replace(/\D/g, ""));
  const fare = isPerTon ? calculateFare(Number(values.weightTon) || 0, price) : price;

  const renderField = (
    name: Exclude<keyof TripFormValues, "priceType">,
    label: string,
    options: React.InputHTMLAttributes<HTMLInputElement> & { isMoney?: boolean } = {},
  ) => {
    const { isMoney, ...inputProps } = options;
    const error = fieldErrors?.[name]?.[0];
    return (
      <div>
        <div className="flex items-center gap-3">
          <label htmlFor={name} className="w-22 shrink-0 font-semibold">
            {label}
          </label>
          <input
            id={name}
            name={name}
            value={values[name]}
            onChange={(event) => {
              const value = isMoney ? withCommas(event.target.value) : event.target.value;
              setValues((previous) => ({ ...previous, [name]: value }));
            }}
            inputMode={isMoney ? "numeric" : undefined}
            autoComplete="off"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${name}-error` : undefined}
            className={inputClass}
            {...inputProps}
          />
        </div>
        {error && (
          <p id={`${name}-error`} className="mt-1 font-semibold text-[#A23809]">
            {error}
          </p>
        )}
      </div>
    );
  };

  return (
    <Form method="post" className="space-y-4">
      <div className="space-y-3 rounded-2xl bg-white p-4 lg:grid lg:grid-cols-2 lg:gap-x-8 lg:gap-y-4 lg:space-y-0 lg:p-6">
        <fieldset className="grid grid-cols-2 gap-2 lg:col-span-2">
          <legend className="sr-only">운임 방식</legend>
          {(
            [
              ["per_ton", "톤당 단가"],
              ["fixed", "정한 금액"],
            ] as const
          ).map(([value, label]) => (
            <label
              key={value}
              className="flex min-h-13 cursor-pointer items-center justify-center rounded-xl border-2 border-[#0B5F3F] font-semibold text-[#0B5F3F] has-checked:bg-[#0B5F3F] has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-[#1D5FD1]"
            >
              <input
                type="radio"
                name="priceType"
                value={value}
                checked={values.priceType === value}
                onChange={() => setValues((previous) => ({ ...previous, priceType: value }))}
                className="sr-only"
              />
              {label}
            </label>
          ))}
        </fieldset>
        {renderField("tripDate", "날짜", { type: "date", required: true })}
        {renderField("partyName", "목상", {
          required: true,
          maxLength: 60,
          list: "party-names",
          readOnly: isPartyLocked,
        })}
        <datalist id="party-names">
          {partyNames.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
        {renderField("origin", "출발", { required: true, maxLength: 60 })}
        {renderField("destination", "도착", { required: true, maxLength: 60 })}
        {renderField("weightTon", "중량(톤)", {
          inputMode: "decimal",
          required: isPerTon,
          placeholder: isPerTon ? "예: 20.5" : "없으면 비워두기",
        })}
        {renderField("price", isPerTon ? "톤당 단가" : "금액", { isMoney: true, required: true })}
        {renderField("weighingFee", "계근비", { isMoney: true, placeholder: "없으면 비워두기" })}
        {renderField("memo", "메모", { maxLength: 500, placeholder: "없으면 비워두기" })}
        <p className="flex items-baseline justify-between border-t border-[#DCE2DE] pt-3 font-semibold lg:col-span-2">
          운송료 <output className="text-2xl font-bold tabular-nums">{formatWon(fare)}</output>
        </p>
      </div>
      {isDuplicate && (
        <div
          role="alert"
          className="rounded-2xl border-2 border-[#A23809] bg-white p-4 font-semibold text-[#A23809]"
        >
          똑같은 운송이 이미 있어요. 다른 운송이 맞으면 한 번 더 저장해 주세요.
          <input type="hidden" name="confirmDuplicate" value="yes" />
        </div>
      )}
      <button
        type="submit"
        name="intent"
        value="save"
        disabled={isSubmitting}
        className="min-h-16 w-full rounded-2xl bg-[#F7C600] text-xl font-bold disabled:opacity-60"
      >
        {isSubmitting ? "저장하는 중" : submitLabel}
      </button>
    </Form>
  );
}

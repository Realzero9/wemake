import { useState, type InputHTMLAttributes } from "react";
import { Form, useNavigation } from "react-router";

const withCommas = (value: string) => {
  const digits = value.replace(/\D/g, "");
  return digits ? Number(digits).toLocaleString("ko-KR") : "";
};

export const toAmount = (value: string) => Number(value.replace(/\D/g, ""));

export const useFormFields = <T extends { [key in keyof T]: string }>(
  initialValues: T,
  fieldErrors?: Partial<Record<keyof T, string[]>>,
) => {
  const [values, setValues] = useState(initialValues);
  const getField = <K extends keyof T & string>(name: K) => ({
    name,
    value: values[name],
    error: fieldErrors?.[name]?.[0],
    onValueChange: (value: string) => setValues((previous) => ({ ...previous, [name]: value })),
  });
  return { values, getField };
};

interface FieldProps {
  name: string;
  value: string;
  error?: string;
  onValueChange: (value: string) => void;
  label: string;
}

export function TextField({
  name,
  value,
  error,
  onValueChange,
  label,
  isMoney = false,
  ...inputProps
}: FieldProps & { isMoney?: boolean } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <div className="flex items-center gap-3">
        <label htmlFor={name} className="w-22 shrink-0 font-semibold">
          {label}
        </label>
        <input
          id={name}
          name={name}
          value={value}
          onChange={(event) => onValueChange(isMoney ? withCommas(event.target.value) : event.target.value)}
          inputMode={isMoney ? "numeric" : undefined}
          autoComplete="off"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${name}-error` : undefined}
          className="h-13 w-full min-w-0 rounded-xl border-2 border-[#7C8B83] bg-white px-3 text-lg text-[#14201A] read-only:bg-[#EEF1EF] focus-visible:outline-3 focus-visible:outline-[#1D5FD1]"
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
}

export function PartyField({
  partyNames,
  ...props
}: FieldProps & { partyNames: string[]; readOnly?: boolean }) {
  return (
    <>
      <TextField {...props} required maxLength={60} list="party-names" />
      <datalist id="party-names">
        {partyNames.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
    </>
  );
}

export function ChoiceField({
  name,
  value,
  onValueChange,
  label,
  options,
  className = "grid-cols-2",
}: Omit<FieldProps, "error"> & { options: readonly (readonly [string, string])[]; className?: string }) {
  return (
    <fieldset className={`grid gap-2 lg:col-span-2 ${className}`}>
      <legend className="sr-only">{label}</legend>
      {options.map(([optionValue, optionLabel]) => (
        <label
          key={optionValue}
          className="flex min-h-13 cursor-pointer items-center justify-center rounded-xl border-2 border-[#0B5F3F] bg-white font-semibold text-[#0B5F3F] has-checked:bg-[#0B5F3F] has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-[#1D5FD1]"
        >
          <input
            type="radio"
            name={name}
            value={optionValue}
            checked={value === optionValue}
            onChange={() => onValueChange(optionValue)}
            className="sr-only"
          />
          {optionLabel}
        </label>
      ))}
    </fieldset>
  );
}

export const useIsSubmitting = () => {
  const navigation = useNavigation();
  return navigation.state !== "idle" && navigation.formMethod === "POST";
};

export function SaveButton({ label }: { label: string }) {
  const isSubmitting = useIsSubmitting();
  return (
    <button
      type="submit"
      name="intent"
      value="save"
      disabled={isSubmitting}
      className="min-h-16 w-full rounded-2xl bg-[#F7C600] text-xl font-bold disabled:opacity-60"
    >
      {isSubmitting ? "저장하는 중" : label}
    </button>
  );
}

export function DuplicateWarning({ kind }: { kind: string }) {
  return (
    <div
      role="alert"
      className="rounded-2xl border-2 border-[#A23809] bg-white p-4 font-semibold text-[#A23809]"
    >
      똑같은 {kind} 이미 있어요. 따로 적는 것이 맞으면 한 번 더 저장해 주세요.
      <input type="hidden" name="confirmDuplicate" value="yes" />
    </div>
  );
}

// 되돌리기 어려운 일은 한 번 더 물어본다. 브라우저 알림창 대신 누른 자리에서 바로 묻는다.
export function ConfirmButton({
  intent,
  label,
  question,
  detail,
  confirmLabel,
  hidden = {},
}: {
  intent: string;
  label: string;
  question: string;
  detail?: string;
  confirmLabel: string;
  hidden?: Record<string, string | number>;
}) {
  const [isAsking, setIsAsking] = useState(false);
  const isSubmitting = useIsSubmitting();
  const buttonClass =
    "min-h-14 w-full rounded-2xl border-2 border-[#A23809] bg-white font-semibold text-[#A23809] disabled:opacity-60";

  if (!isAsking) {
    return (
      <button type="button" onClick={() => setIsAsking(true)} className={buttonClass}>
        {label}
      </button>
    );
  }
  return (
    <Form method="post" className="space-y-3 rounded-2xl border-2 border-[#A23809] bg-white p-4">
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <div role="alert">
        <p className="text-xl font-bold">{question}</p>
        {detail && <p>{detail}</p>}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          autoFocus
          onClick={() => setIsAsking(false)}
          className="min-h-14 rounded-2xl border-2 border-[#7C8B83] bg-white font-semibold"
        >
          그만두기
        </button>
        <button type="submit" name="intent" value={intent} disabled={isSubmitting} className={buttonClass}>
          {confirmLabel}
        </button>
      </div>
    </Form>
  );
}

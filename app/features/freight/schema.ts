import { z } from "zod";
import { EXPENSE_CATEGORY_KEYS, REMAINDERS } from "./constants";

const requiredText = (label: string) =>
  z
    .string()
    .transform((value) => value.trim().replace(/\s+/g, " "))
    .pipe(z.string().min(1, `${label} 칸을 채워 주세요.`).max(60, `${label} 칸이 너무 길어요.`));

const money = (label: string) =>
  z
    .string()
    .transform((value) => value.replace(/[,\s]/g, ""))
    .pipe(z.string().regex(/^\d{0,10}$/, `${label} 칸에는 숫자만 적어 주세요.`))
    .transform((value) => Number(value || 0));

const requiredMoney = (label: string) =>
  money(label).refine((value) => value > 0, `${label} 칸을 채워 주세요.`);

const date = z.string().date("날짜를 확인해 주세요.");
const memo = z.string().trim().max(500, "메모가 너무 길어요.");
const optionalText = (label: string) => z.string().trim().max(60, `${label} 칸이 너무 길어요.`);

// 브라우저의 검사는 건너뛸 수 있으므로 서버에서 다시 검사한다.
export const tripFormSchema = z
  .object({
    tripDate: date,
    partyName: requiredText("목상"),
    origin: requiredText("출발"),
    destination: requiredText("도착"),
    priceType: z.enum(["per_ton", "fixed"]),
    weightTon: z
      .string()
      .trim()
      .regex(/^(\d{1,4}(\.\d{1,2})?)?$/, "중량은 25.46처럼 소수 둘째 자리까지 적어 주세요.")
      .transform((value) => (Number(value) > 0 ? Number(value) : null)),
    price: money("금액"),
    weighingFee: money("계근비"),
    memo,
  })
  .superRefine((data, context) => {
    if (data.price === 0) {
      context.addIssue({ code: "custom", path: ["price"], message: "금액을 적어 주세요." });
    }
    if (data.priceType === "per_ton" && data.weightTon === null) {
      context.addIssue({ code: "custom", path: ["weightTon"], message: "중량을 적어 주세요." });
    }
  });

export type TripFormData = z.output<typeof tripFormSchema>;
export type TripFieldErrors = Partial<Record<keyof TripFormData, string[]>>;

export const paymentFormSchema = z.object({
  paidOn: date,
  partyName: requiredText("목상"),
  amount: requiredMoney("금액"),
  payerName: optionalText("보낸 사람"),
  memo,
});

export type PaymentFormData = z.output<typeof paymentFormSchema>;
export type PaymentFieldErrors = Partial<Record<keyof PaymentFormData, string[]>>;

export const expenseFormSchema = z.object({
  spentOn: date,
  category: z.enum(EXPENSE_CATEGORY_KEYS),
  amount: requiredMoney("금액"),
  vendor: optionalText("쓴 곳"),
  memo,
});

export type ExpenseFormData = z.output<typeof expenseFormSchema>;
export type ExpenseFieldErrors = Partial<Record<keyof ExpenseFormData, string[]>>;

export const matchFormSchema = z.object({
  picks: z
    .array(z.string().regex(/^(trip|statement)-\d{1,15}$/))
    .min(1)
    .max(500),
  withVat: z.enum(["yes", "no"]).transform((value) => value === "yes"),
  expectedTotal: z.coerce.number().int().nonnegative(),
  remainder: z.enum(REMAINDERS),
});

export type MatchFormData = z.output<typeof matchFormSchema>;

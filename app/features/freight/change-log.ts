import { formatDay, formatWon } from "./ledger";
import { getExpenseLabel } from "./constants";

// DB 의 freight_history 를 사람이 읽을 수 있는 문장으로 바꾼다.

type Row = Record<string, unknown>;

export interface HistoryRow {
  history_id: number;
  table_name: string;
  action: string;
  old_row: unknown;
  new_row: unknown;
  changed_by: string | null;
  changed_at: string;
}

export interface ChangeEntry {
  key: string;
  action: string;
  title: string;
  changes: { label: string; before: string; after: string }[];
  changedAt: string;
  changedBy: string | null;
}

const asRow = (value: unknown): Row => (value && typeof value === "object" ? (value as Row) : {});
const asText = (value: unknown) =>
  value === null || value === undefined || value === "" ? "없음" : String(value);
const asWon = (value: unknown) => (value === null || value === undefined ? "없음" : formatWon(Number(value)));
const asDay = (value: unknown) => formatDay(String(value));

type Format = (value: unknown, partyNames: Map<number, string>) => string;

const asParty: Format = (value, partyNames) => partyNames.get(Number(value)) ?? "없음";

// 여기에 적은 칸만 화면에 보여준다.
const tables: Record<string, { label: string; fields: Record<string, [string, Format]> }> = {
  freight_trips: {
    label: "운송",
    fields: {
      trip_date: ["날짜", asDay],
      party_id: ["목상", asParty],
      origin: ["출발", asText],
      destination: ["도착", asText],
      weight_ton: ["중량", (value) => (value === null ? "없음" : `${value}톤`)],
      unit_price: ["톤당 단가", asWon],
      fare: ["운송료", asWon],
      weighing_fee: ["계근비", asWon],
      memo: ["메모", asText],
    },
  },
  freight_payments: {
    label: "입금",
    fields: {
      paid_on: ["날짜", asDay],
      party_id: ["목상", asParty],
      amount: ["금액", asWon],
      payer_name: ["보낸 사람", asText],
      memo: ["메모", asText],
    },
  },
  freight_expenses: {
    label: "비용",
    fields: {
      spent_on: ["날짜", asDay],
      category: ["종류", (value) => getExpenseLabel(String(value))],
      amount: ["금액", asWon],
      vendor: ["쓴 곳", asText],
      memo: ["메모", asText],
    },
  },
  freight_parties: {
    label: "목상",
    fields: {
      name: ["이름", asText],
      business_name: ["회사 이름", asText],
      business_no: ["사업자 번호", asText],
      phone: ["전화번호", asText],
      memo: ["메모", asText],
    },
  },
};

const getTitle = (tableName: string, row: Row, partyNames: Map<number, string>) => {
  const party = asParty(row.party_id, partyNames);
  if (tableName === "freight_trips") {
    return `${party} ${asText(row.origin)} → ${asText(row.destination)} (${asDay(row.trip_date)})`;
  }
  if (tableName === "freight_payments") return `${party} ${asWon(row.amount)} (${asDay(row.paid_on)})`;
  if (tableName === "freight_expenses") {
    return `${getExpenseLabel(String(row.category))} ${asWon(row.amount)} (${asDay(row.spent_on)})`;
  }
  return asText(row.name);
};

const getChanges = (tableName: string, before: Row, after: Row, partyNames: Map<number, string>) =>
  Object.entries(tables[tableName].fields)
    .filter(([field]) => before[field] !== after[field])
    .map(([field, [label, format]]) => ({
      label,
      before: format(before[field], partyNames),
      after: format(after[field], partyNames),
    }));

export const describeHistory = (rows: HistoryRow[], partyNames: Map<number, string>): ChangeEntry[] => {
  // 한 트랜잭션에서 바뀐 줄은 changed_at 이 모두 같다. 맞추기처럼 여러 줄이 바뀌는 일을 하나로 묶는다.
  const groups = new Map<string, HistoryRow[]>();
  for (const row of rows) groups.set(row.changed_at, [...(groups.get(row.changed_at) ?? []), row]);

  return [...groups.values()].flatMap((group): ChangeEntry[] => {
    const { history_id, changed_at, changed_by } = group[0];
    const common = { changedAt: changed_at, changedBy: changed_by };

    const released = group.filter(
      (row) => row.table_name === "freight_statements" && row.action === "delete",
    );
    if (released.length > 0) {
      return released.map((row) => {
        const statement = asRow(row.old_row);
        return {
          ...common,
          key: String(row.history_id),
          action: "맞추기를 풂",
          title: `${asParty(statement.party_id, partyNames)} ${asText(statement.title)}`,
          changes: [],
        };
      });
    }

    const matched = group.filter(
      (row) =>
        row.table_name === "freight_trips" &&
        row.action === "update" &&
        asRow(row.old_row).statement_id === null &&
        asRow(row.new_row).statement_id !== null,
    );
    if (matched.length > 0) {
      const party = asParty(asRow(matched[0].old_row).party_id, partyNames);
      return [
        {
          ...common,
          key: String(history_id),
          action: "입금과 맞춤",
          title: `${party} 운송 ${matched.length}건`,
          changes: [],
        },
      ];
    }

    return group.flatMap((row) => {
      const table = tables[row.table_name];
      if (!table) return [];
      const before = asRow(row.old_row);
      const isDelete = row.action === "delete";
      const changes = isDelete ? [] : getChanges(row.table_name, before, asRow(row.new_row), partyNames);
      if (!isDelete && changes.length === 0) return [];
      return [
        {
          ...common,
          key: String(row.history_id),
          action: `${table.label} ${isDelete ? "지움" : "고침"}`,
          title: getTitle(row.table_name, before, partyNames),
          changes,
        },
      ];
    });
  });
};

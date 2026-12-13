// Browser port of the validators in github.com/harshzcodes/dq-framework.
// Each validator takes (rows, columns, rule) and returns a boolean array: true = row failed.
// Rules mirror config/rules.yaml in that repository.

const NULL_TOKENS = new Set(["", "null", "none", "nan", "n/a", "na"]);

export function parseCsv(text) {
  const lines = [];
  let row = [], field = "", quoted = false;
  text = text.replace(/^﻿/, "");
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      lines.push(row); row = [];
    } else field += c;
  }
  if (field !== "" || row.length) { row.push(field); lines.push(row); }
  const nonEmpty = lines.filter((r) => !(r.length === 1 && r[0] === ""));
  const columns = nonEmpty[0].map((c) => c.trim());
  const rows = nonEmpty.slice(1).map((r) => {
    const o = {};
    columns.forEach((c, j) => {
      const v = (r[j] ?? "").trim();
      o[c] = NULL_TOKENS.has(v.toLowerCase()) ? null : v;
    });
    return o;
  });
  return { columns, rows };
}

const isNull = (v) => v === null || v === undefined;
const rowKey = (row, cols) => JSON.stringify(cols.map((c) => row[c] ?? null));
const NUMBER = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;
const toNumber = (v) => (isNull(v) || !NUMBER.test(v) ? NaN : Number(v));

function today() {
  const d = new Date();
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
}
function parseDate(v) {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(v ?? "");
  if (!m) return null;
  const [y, mo, d] = [+m[1], +m[2], +m[3]];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d ? dt : null;
}
const bound = (v) => (v === "today" ? today() : parseDate(v));

function exactRepeats(rows, cols) {
  const seen = new Set();
  return rows.map((r) => {
    const k = rowKey(r, cols);
    if (seen.has(k)) return true;
    seen.add(k);
    return false;
  });
}

export const VALIDATORS = {
  required_columns(rows, columns, rule) {
    const missing = rule.columns.filter((c) => !columns.includes(c));
    return { failed: rows.map(() => missing.length > 0), datasetLevel: true,
      details: missing.length ? `missing columns: ${missing.join(", ")}` : "" };
  },
  not_null: (rows, _c, rule) => ({ failed: rows.map((r) => isNull(r[rule.column])) }),
  no_duplicate_rows: (rows, columns, rule) => ({ failed: exactRepeats(rows, rule.columns || columns) }),
  unique(rows, columns, rule) {
    const repeat = exactRepeats(rows, columns);
    const counts = new Map();
    const cand = rows.map((r, i) => !repeat[i] && rule.columns.every((c) => !isNull(r[c])));
    rows.forEach((r, i) => { if (cand[i]) { const k = rowKey(r, rule.columns); counts.set(k, (counts.get(k) || 0) + 1); } });
    return { failed: rows.map((r, i) => cand[i] && counts.get(rowKey(r, rule.columns)) > 1) };
  },
  dtype(rows, _c, rule) {
    const ok = rule.expected === "integer" ? (v) => /^[+-]?\d+$/.test(v) : (v) => !Number.isNaN(toNumber(v));
    return { failed: rows.map((r) => !isNull(r[rule.column]) && !ok(r[rule.column])) };
  },
  valid_date(rows, _c, rule) {
    const lo = rule.min_date ? bound(rule.min_date) : null;
    const hi = rule.max_date ? bound(rule.max_date) : null;
    return { failed: rows.map((r) => {
      const v = r[rule.column];
      if (isNull(v)) return false;
      const d = parseDate(v);
      return !d || (lo && d < lo) || (hi && d > hi);
    }) };
  },
  numeric_range(rows, _c, rule) {
    return { failed: rows.map((r) => {
      const n = toNumber(r[rule.column]);
      if (Number.isNaN(n)) return false;
      return ("min" in rule && n < rule.min) || ("max" in rule && n > rule.max);
    }) };
  },
  allowed_values(rows, _c, rule) {
    const allowed = new Set(rule.values.map((v) => String(v).toLowerCase()));
    return { failed: rows.map((r) => !isNull(r[rule.column]) && !allowed.has(r[rule.column].toLowerCase())) };
  },
  regex(rows, _c, rule) {
    const re = new RegExp(`^(?:${rule.pattern})$`);
    return { failed: rows.map((r) => !isNull(r[rule.column]) && !re.test(r[rule.column])) };
  },
};

const ruleColumns = (rule) => rule.columns?.length ? rule.columns : rule.column ? [rule.column] : [];

// Runs one dataset's rules over one file, like engine.validate() in the Python project.
export function validate({ columns, rows }, rules) {
  const results = [];
  const flags = [];
  let fileRejected = false;
  for (const rule of rules) {
    const severity = rule.severity || "error";
    const absent = ruleColumns(rule).filter((c) => !columns.includes(c));
    const out = rule.type !== "required_columns" && absent.length
      ? { failed: rows.map(() => true), details: `column(s) not in file: ${absent.join(", ")}` }
      : VALIDATORS[rule.type](rows, columns, rule);
    const rowsFailed = out.failed.filter(Boolean).length;
    const pct = rows.length ? (100 * rowsFailed) / rows.length : 0;
    const status = pct <= (rule.max_failure_pct || 0) ? "PASS" : "FAIL";
    results.push({ id: rule.id, type: rule.type, severity, status, rowsFailed, pct, details: out.details || "" });
    if (severity === "error") {
      flags.push([rule.id, out.failed]);
      if (out.datasetLevel && rowsFailed) { fileRejected = true; break; }
    }
  }
  const reasons = rows.map((_, i) => fileRejected ? [results.at(-1).id] : flags.filter(([, f]) => f[i]).map(([id]) => id));
  return { results, reasons, rejected: reasons.map((r) => r.length > 0), fileRejected };
}

export const DATASETS = {
  sales: {
    match: (name) => /^sales_.*\.csv$/.test(name),
    rules: [
      { id: "sales_required_columns", type: "required_columns", columns: ["order_id", "order_date", "customer_id", "product_id", "quantity", "unit_price"] },
      { id: "sales_order_id_not_null", type: "not_null", column: "order_id" },
      { id: "sales_customer_id_not_null", type: "not_null", column: "customer_id" },
      { id: "sales_order_date_not_null", type: "not_null", column: "order_date" },
      { id: "sales_no_duplicate_rows", type: "no_duplicate_rows" },
      { id: "sales_order_id_unique", type: "unique", columns: ["order_id"] },
      { id: "sales_quantity_is_integer", type: "dtype", column: "quantity", expected: "integer" },
      { id: "sales_unit_price_is_number", type: "dtype", column: "unit_price", expected: "float" },
      { id: "sales_order_date_valid", type: "valid_date", column: "order_date", min_date: "2020-01-01", max_date: "today" },
      { id: "sales_quantity_positive", type: "numeric_range", column: "quantity", min: 1 },
      { id: "sales_unit_price_not_negative", type: "numeric_range", column: "unit_price", min: 0 },
      { id: "sales_payment_method_allowed", type: "allowed_values", column: "payment_method", values: ["Card", "Cash", "PayPal", "Gift Card"] },
      { id: "sales_category_allowed", type: "allowed_values", column: "category", values: ["Electronics", "Home", "Clothing", "Toys", "Grocery"] },
      { id: "sales_country_known", type: "allowed_values", column: "country", values: ["United States", "Canada", "United Kingdom", "Germany", "India"], severity: "warn", max_failure_pct: 2 },
    ],
  },
  customers: {
    match: (name) => /^customers.*\.csv$/.test(name),
    rules: [
      { id: "customers_required_columns", type: "required_columns", columns: ["customer_id", "customer_name", "email", "signup_date"] },
      { id: "customers_id_not_null", type: "not_null", column: "customer_id" },
      { id: "customers_email_not_null", type: "not_null", column: "email" },
      { id: "customers_no_duplicate_rows", type: "no_duplicate_rows" },
      { id: "customers_id_unique", type: "unique", columns: ["customer_id"] },
      { id: "customers_id_format", type: "regex", column: "customer_id", pattern: "C\\d{4}" },
      { id: "customers_email_format", type: "regex", column: "email", pattern: "[^@\\s]+@[^@\\s]+\\.[^@\\s]+" },
      { id: "customers_signup_date_valid", type: "valid_date", column: "signup_date", max_date: "today" },
      { id: "customers_segment_allowed", type: "allowed_values", column: "segment", values: ["Consumer", "Corporate", "Small Business"] },
    ],
  },
};

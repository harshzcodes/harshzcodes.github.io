import { parseCsv, validate, DATASETS } from "./dq-engine.js";

const BATCHES = {
  batch_1: ["customers.csv", "sales_2026_01_legacy_export.csv", "sales_2026_01_store_a.csv", "sales_2026_01_store_b.csv"],
  batch_2: ["customers.csv", "sales_2026_02_store_a.csv"],
};
const PREVIEW_ROWS = 12;

const root = document.getElementById("dq-demo");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const disabled = new Set();   // rule ids switched off by the visitor
const cache = new Map();
let runToken = 0;

const el = (tag, attrs = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") n.className = v; else if (k === "text") n.textContent = v; else n.setAttribute(k, v);
  }
  kids.flat(Infinity).forEach((k) => k != null && n.append(k));
  return n;
};
const fmtPct = (p) => (p === 0 ? "0%" : p < 0.1 ? "<0.1%" : `${p.toFixed(p < 10 ? 2 : 1)}%`);

async function loadFile(batch, name) {
  const key = `${batch}__${name}`;
  if (!cache.has(key)) {
    const res = await fetch(`assets/data/${key}`);
    if (!res.ok) throw new Error(`Could not load ${name} (HTTP ${res.status}).`);
    cache.set(key, parseCsv(await res.text()));
  }
  return cache.get(key);
}

function datasetFor(name) {
  const [id, ds] = Object.entries(DATASETS).find(([, d]) => d.match(name));
  return { id, ds };
}

function ruleColumns(rule) { return rule.columns?.length ? rule.columns : rule.column ? [rule.column] : []; }

async function run() {
  const token = ++runToken;
  const batch = root.querySelector('input[name="batch"]:checked').value;
  const wall = root.querySelector(".wall");
  const summary = root.querySelector(".summary");
  summary.textContent = "Checking records…";
  wall.replaceChildren();

  let files;
  try {
    files = await Promise.all(BATCHES[batch].map(async (name) => {
      const data = await loadFile(batch, name);
      const { id, ds } = datasetFor(name);
      const rules = ds.rules.filter((r) => !disabled.has(r.id));
      return { name, dataset: id, allRules: ds.rules, data, report: validate(data, rules) };
    }));
  } catch (err) {
    summary.textContent = `${err.message} Reload the page to try again.`;
    return;
  }
  if (token !== runToken) return;

  // Record wall: one square per record.
  const cellSets = files.map((f) => {
    const cells = f.data.rows.map(() => el("i"));
    wall.append(el("div", { class: "wall-file" },
      el("p", {}, el("b", { text: f.name }), el("br"), `${f.data.rows.length} records, ${f.dataset} rules`),
      el("div", { class: "cells", "aria-hidden": "true" }, cells)));
    return cells;
  });
  const paint = (fi, i) => cellSets[fi][i].classList.add(files[fi].report.rejected[i] ? "no" : "ok");
  const all = files.flatMap((f, fi) => f.data.rows.map((_, i) => [fi, i]));
  if (reduceMotion.matches || document.hidden) all.forEach(([fi, i]) => paint(fi, i));
  else await new Promise((done) => {
    let k = 0;
    const step = () => {
      if (token !== runToken) return done();
      const end = Math.min(all.length, k + Math.ceil(all.length / 45));
      for (; k < end; k++) paint(...all[k]);
      k < all.length ? requestAnimationFrame(step) : done();
    };
    requestAnimationFrame(step);
  });
  if (token !== runToken) return;

  const total = all.length;
  const held = files.reduce((s, f) => s + f.report.rejected.filter(Boolean).length, 0);
  const fileRejects = files.filter((f) => f.report.fileRejected);
  summary.replaceChildren(
    `${total.toLocaleString()} records checked. `,
    el("span", { class: "n-ok", text: (total - held).toLocaleString() }), " loaded into the warehouse, ",
    el("span", { class: "n-no", text: held.toLocaleString() }), ` quarantined (${fmtPct((100 * held) / total)}).`,
    fileRejects.length ? ` ${fileRejects.map((f) => f.name).join(", ")} was rejected whole because a required column is missing.` : "",
  );
  renderRules(files);
  renderQuarantine(files);
}

function renderRules(files) {
  const body = root.querySelector("#dq-rules tbody");
  body.replaceChildren();
  // Merge results across files that share a dataset.
  for (const [dsId, ds] of Object.entries(DATASETS)) {
    const fs = files.filter((f) => f.dataset === dsId);
    if (!fs.length) continue;
    for (const rule of ds.rules) {
      const off = disabled.has(rule.id);
      let failed = 0, checked = 0, ran = false, status = "PASS";
      for (const f of fs) {
        const r = f.report.results.find((x) => x.id === rule.id);
        if (!r) continue;
        ran = true; failed += r.rowsFailed; checked += f.data.rows.length;
        if (r.status === "FAIL") status = "FAIL";
      }
      const box = el("input", { type: "checkbox", "aria-label": `Apply rule ${rule.id}` });
      box.checked = !off;
      box.addEventListener("change", () => { box.checked ? disabled.delete(rule.id) : disabled.add(rule.id); run(); });
      const statusCell = off ? el("span", { class: "tag warn", text: "Off" })
        : !ran ? el("span", { class: "tag warn", text: "Skipped" })
        : el("span", { class: `tag ${status === "PASS" ? "pass" : "fail"}`, text: status === "PASS" ? "Pass" : "Fail" });
      const sev = (rule.severity || "error") === "warn" ? " (report only)" : "";
      body.append(el("tr", off ? { class: "off" } : {},
        el("td", {}, el("label", { class: "toggle" }, box)),
        el("td", { class: "mono" }, rule.id, sev ? el("span", { class: "visually-hidden", text: sev }) : null, sev ? el("br") : null, sev ? el("small", { text: "warn only" }) : null),
        el("td", { class: "num", text: ran && !off ? `${failed} (${fmtPct(checked ? (100 * failed) / checked : 0)})` : "–" }),
        el("td", {}, statusCell)));
    }
  }
}

function renderQuarantine(files) {
  const body = root.querySelector("#dq-quarantine tbody");
  const more = root.querySelector("#dq-more");
  const rows = [];
  for (const f of files) {
    const rules = Object.fromEntries(f.allRules.map((r) => [r.id, r]));
    f.report.reasons.forEach((reasons, i) => {
      if (!reasons.length) return;
      const evidence = reasons.map((id) => {
        const rule = rules[id];
        if (rule.type === "required_columns") return `file is missing ${rule.columns.filter((c) => !f.data.columns.includes(c)).join(", ")}`;
        const cols = rule.type === "no_duplicate_rows" ? [] : ruleColumns(rule);
        if (!cols.length) return "exact copy of an earlier row";
        return cols.map((c) => `${c} = ${f.data.rows[i][c] ?? "empty"}`).join(", ");
      });
      rows.push({ file: f.name, line: i + 2, reasons, evidence });
    });
  }
  const show = (n) => {
    body.replaceChildren(...rows.slice(0, n).map((r) => el("tr", {},
      el("td", { class: "mono", text: `${r.file}:${r.line}` }),
      el("td", { class: "mono" }, r.reasons.map((x, j) => [j ? el("br") : null, x])),
      el("td", { class: "mono" }, r.evidence.map((x, j) => [j ? el("br") : null, el("span", { class: "bad", text: x })])))));
    if (!rows.length) body.append(el("tr", {}, el("td", { colspan: "3", text: "Nothing quarantined. Every record passed the active rules." })));
  };
  show(PREVIEW_ROWS);
  more.hidden = rows.length <= PREVIEW_ROWS;
  more.textContent = `Show all ${rows.length} quarantined records`;
  more.onclick = () => { show(rows.length); more.hidden = true; };
}

root.querySelector("#dq-run").addEventListener("click", run);
root.querySelectorAll('input[name="batch"]').forEach((r) => r.addEventListener("change", run));
// First run happens when the demo scrolls into view, so the visitor sees it.
const io = new IntersectionObserver((entries) => {
  if (entries.some((e) => e.isIntersecting)) { io.disconnect(); run(); }
}, { threshold: 0.2 });
io.observe(root);

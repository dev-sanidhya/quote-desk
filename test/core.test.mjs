import assert from "node:assert/strict";
import { toMetric, parseRFQ, findProducts, buildQuote, rfqGaps, runWorkflow, replyDraft, CATALOG } from "../core.js";

const TODAY = new Date(Date.UTC(2026, 10, 29));
const S1 = "Hi team,\nWe need 2 x 55 kW screw compressors for our plant in Sharjah. Working pressure 8 bar. Delivery within 6 weeks.\nRegards,\nOmar Khalid, Gulf Packaging LLC\nomar@gulfpack-example.com";
const S2 = "Need compressed air for our packing line: 350 cfm at 110 psi, one compressor plus a dryer. Delivery to Dubai by 20 Dec, ASAP please.\n- Ravi, Delta Foods";
const S3 = "Please quote 1 compressor, 37 kW delivering 12 m3/min at 7 bar for Abu Dhabi. Also 120 m of DN80 pipe.\nThanks,\nLayla Hassan\nDesert Cooling Co";
const S4 = "Hello, please send price for an air compressor.\nThanks,\nSam";

let pass = 0;
const t = (name, fn) => { try { fn(); pass++; console.log("ok   " + name); } catch (e) { console.log("FAIL " + name + "\n     " + e.message.split("\n")[0]); process.exitCode = 1; } };
const near = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);

t("units: cfm, psi, hp, tons", () => {
  near(toMetric(350, "cfm").value, 9.911, 0.01); near(toMetric(110, "psi").value, 7.584, 0.01);
  near(toMetric(75, "hp").value, 55.93, 0.05); near(toMetric(100, "TR").value, 351.7, 0.1); near(toMetric(600, "m3/h").value, 10, 0.001);
  assert.equal(toMetric(5, "parsecs"), null); assert.equal(toMetric("x", "bar"), null);
});
t("S1 parse", () => {
  const p = parseRFQ(S1, TODAY);
  assert.equal(p.items.length, 1); assert.equal(p.items[0].qty, 2); assert.equal(p.items[0].power.value, 55); assert.equal(p.items[0].pressure.value, 8);
  assert.equal(p.location, "Sharjah"); assert.equal(p.delivery.weeks, 6); assert.equal(p.customer.name, "Omar Khalid"); assert.equal(p.customer.company, "Gulf Packaging LLC"); assert.equal(p.customer.email, "omar@gulfpack-example.com");
});
t("S1 workflow and quote maths", () => {
  const w = runWorkflow(S1, TODAY);
  assert.equal(w.quote.items[0].sku, "SC-55"); assert.equal(w.quote.subtotal, 55800); assert.equal(w.quote.discount_pct, 3);
  near(w.quote.discount, 1674); near(w.quote.net, 54126); near(w.quote.vat, 2706.3); near(w.quote.total, 56832.3);
  assert.equal(w.quote.flags.length, 0);
});
t("S2 parse: two items, specs converted, date, urgent", () => {
  const p = parseRFQ(S2, TODAY);
  assert.deepEqual(p.items.map(i => i.type), ["compressor", "dryer"]); assert.equal(p.items[0].qty, 1);
  near(p.items[0].flow.value, 9.911, 0.01); near(p.items[0].pressure.value, 7.584, 0.01);
  assert.equal(p.location, "Dubai"); assert.equal(p.delivery.urgent, true); near(p.delivery.weeks, 3, 0.3); assert.equal(p.customer.name, "Ravi");
});
t("S2 workflow: SC-90 + dryer sized to compressor, delivery flagged", () => {
  const w = runWorkflow(S2, TODAY);
  assert.deepEqual(w.quote.items.map(i => i.sku), ["SC-90", "RD-24"]);
  assert.ok(w.quote.flags.some(f => /lead time/.test(f)), "expected lead-time flag");
  assert.ok(w.issues.some(i => /SC-55 is only/.test(i)), "expected near-miss note for SC-55"); assert.equal(w.gaps.needsHuman, true);
});
t("S3: power and flow conflict surfaces, pipe priced per metre", () => {
  const w = runWorkflow(S3, TODAY);
  assert.equal(w.parsed.items.length, 2);
  const c = w.parsed.items[0].match.matches[0];
  assert.equal(c.sku, "SC-90"); assert.ok(c.notes.some(n => /37 kW/.test(n)));
  assert.ok(w.gaps.questions.some(q => /Which figure is right/.test(q)), "conflict must reach the customer questions"); assert.equal(w.gaps.needsHuman, true);
  const pipe = w.quote.items.find(i => i.sku === "PIPE-80"); assert.equal(pipe.qty, 120); assert.equal(pipe.line_total, 7680);
});
t("S4 vague: no quote, asks the right questions, needs a human", () => {
  const w = runWorkflow(S4, TODAY);
  assert.equal(w.quote, null); assert.equal(w.gaps.needsHuman, true);
  const q = w.gaps.questions.join(" | ");
  assert.ok(/air flow/.test(q) && /pressure/.test(q) && /delivered/.test(q) && /delivery/.test(q), q);
});
t("pressure above every unit is rejected clearly", () => {
  const r = findProducts({ type: "compressor", pressure_bar: 20, flow_m3min: 3 });
  assert.equal(r.matches.length, 0); assert.ok(/reaches 20 bar/.test(r.issues[0]));
});
t("high pressure picks HP-37", () => {
  const r = findProducts({ type: "compressor", pressure_bar: 13, flow_m3min: 4 });
  assert.equal(r.matches[0].sku, "HP-37");
});
t("chiller in tons converts and matches", () => {
  const p = parseRFQ("Need one chiller of 100 TR for Doha.", TODAY);
  const r = findProducts({ type: "chiller", cooling_kw: p.items[0].cooling.value });
  assert.equal(r.matches[0].sku, "CHL-500");
});
t("empty and junk input never throw", () => {
  for (const x of ["", "   ", null, undefined, "asdf qwer 1234", "compressor"]) { const w = runWorkflow(x, TODAY); assert.ok(w.gaps); assert.ok(replyDraft(w).includes("Hi")); }
});
t("unknown SKU and quantity zero are flagged not crashed", () => {
  const q = buildQuote({ lines: [{ sku: "NOPE", qty: 1 }, { sku: "SC-15", qty: 0 }] });
  assert.ok(q.flags.some(f => /Unknown SKU/.test(f))); assert.equal(q.subtotal, 0);
});
t("discount tiers", () => {
  assert.equal(buildQuote({ lines: [{ sku: "SC-160", qty: 2 }] }).discount_pct, 5);
  assert.equal(buildQuote({ lines: [{ sku: "SC-15", qty: 1 }] }).discount_pct, 0);
});
t("catalog sanity: unique SKUs, positive prices", () => {
  assert.equal(new Set(CATALOG.map(p => p.sku)).size, CATALOG.length); assert.ok(CATALOG.every(p => p.price > 0));
});
console.log(`\n${pass} passed`);
for (const [n, s] of [["S2", S2], ["S3", S3]]) { const w = runWorkflow(s, TODAY); console.log(`\n--- ${n} reply draft ---\n` + replyDraft(w)); }

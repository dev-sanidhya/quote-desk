// Starts the server over stdio and drives it like Claude would: list tools, run the S3 workflow step by step.
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const client = new Client({ name: "test-client", version: "0.0.1" });
await client.connect(new StdioClientTransport({ command: "node", args: [path.join(here, "server.mjs")] }));
const call = async (name, args) => { const r = await client.callTool({ name, arguments: args }); const t = r.content[0].text; return { isError: !!r.isError, data: r.isError ? t : JSON.parse(t) }; };
let pass = 0; const t = async (n, fn) => { try { await fn(); pass++; console.log("ok   " + n); } catch (e) { console.log("FAIL " + n + "\n     " + e.message.split("\n")[0]); process.exitCode = 1; } };

await t("lists 7 tools", async () => {
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map(x => x.name).sort(), ["build_quote", "convert_units", "find_products", "list_catalog", "parse_rfq", "rfq_gaps", "zoho_payload"]);
  assert.ok(tools.every(x => x.description && x.inputSchema));
});
await t("convert_units: 350 cfm", async () => { const r = await call("convert_units", { value: 350, unit: "cfm" }); assert.ok(Math.abs(r.data.value - 9.911) < 0.01); });
await t("convert_units: unknown unit is a clean error", async () => { const r = await call("convert_units", { value: 1, unit: "parsec" }); assert.equal(r.isError, true); });
await t("find_products: 12 m3/min at 7 bar with 37 kW asked", async () => {
  const r = await call("find_products", { type: "compressor", flow_m3min: 12, pressure_bar: 7, power_kw: 37 });
  assert.equal(r.data.matches[0].sku, "SC-90"); assert.ok(r.data.matches[0].notes.some(n => n.includes("Which figure is right")));
});
await t("find_products: impossible pressure", async () => { const r = await call("find_products", { type: "compressor", flow_m3min: 3, pressure_bar: 25 }); assert.equal(r.data.matches.length, 0); assert.ok(r.data.issues[0].includes("25 bar")); });
let quote;
await t("build_quote: exact maths, lead-time flag", async () => {
  const r = await call("build_quote", { customer: { name: "Layla" }, lines: [{ sku: "SC-90", qty: 1 }, { sku: "PIPE-80", length_m: 120 }], requested_weeks: 4 });
  quote = r.data; assert.equal(quote.subtotal, 51680); assert.equal(quote.discount_pct, 3); assert.ok(Math.abs(quote.total - 52636.08) < 0.01); assert.ok(quote.flags.some(f => f.includes("lead time")));
});
await t("rfq_gaps: asks for the missing pressure and delivery", async () => {
  const r = await call("rfq_gaps", { items: [{ type: "compressor", flow_m3min: 5 }], location: "Dubai" });
  assert.ok(r.data.questions.some(q => q.includes("pressure"))); assert.ok(r.data.questions.some(q => q.includes("delivery")));
});
await t("zoho_payload: builds JSON, sends nothing", async () => {
  const r = await call("zoho_payload", { customer: { name: "Layla", company: "Desert Cooling Co" }, location: "Abu Dhabi", items: [{ type: "compressor", qty: 1 }], quote });
  assert.equal(r.data.module, "Deals"); assert.equal(r.data.data[0].Amount, quote.total); assert.equal(r.data.data[0].Needs_Human_Review, true);
});
await t("parse_rfq: fallback parser works", async () => { const r = await call("parse_rfq", { email_text: "We need 2 x 55 kW screw compressors in Sharjah at 8 bar. Regards,\nOmar Khalid, Gulf Packaging LLC" }); assert.equal(r.data.items[0].qty, 2); assert.equal(r.data.location, "Sharjah"); });
await t("rejects bad input (negative quantity) without crashing", async () => {
  const r = await client.callTool({ name: "find_products", arguments: { type: "compressor", qty: -2 } }).catch(e => ({ isError: true, err: e }));
  assert.ok(r.isError || r.err);
  const ok = await call("convert_units", { value: 1, unit: "bar" }); assert.equal(ok.data.value, 1);
});
console.log(`\n${pass} passed`);
await client.close();

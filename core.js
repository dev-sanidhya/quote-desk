// Quote Desk core: pure functions, no dependencies. Used by the web demo and the MCP server.
// The catalog below is SAMPLE data. Replace it with your own price list (for example from Zoho Books).

export const CATALOG = [
  { sku: "SC-15", type: "compressor", name: "Rotary screw compressor 15 kW", power_kw: 15, flow_m3min: 2.4, max_bar: 8.5, price: 9800, lead_weeks: 3 },
  { sku: "SC-30", type: "compressor", name: "Rotary screw compressor 30 kW", power_kw: 30, flow_m3min: 5.1, max_bar: 8.5, price: 16500, lead_weeks: 4 },
  { sku: "SC-55", type: "compressor", name: "Rotary screw compressor 55 kW", power_kw: 55, flow_m3min: 9.6, max_bar: 8.5, price: 27900, lead_weeks: 6 },
  { sku: "SC-90", type: "compressor", name: "Rotary screw compressor 90 kW", power_kw: 90, flow_m3min: 15.8, max_bar: 10, price: 44000, lead_weeks: 8 },
  { sku: "SC-160", type: "compressor", name: "Rotary screw compressor 160 kW", power_kw: 160, flow_m3min: 27.5, max_bar: 10, price: 78500, lead_weeks: 10 },
  { sku: "HP-37", type: "compressor", name: "High pressure screw compressor 37 kW", power_kw: 37, flow_m3min: 4.2, max_bar: 13.5, price: 24000, lead_weeks: 8 },
  { sku: "RD-6", type: "dryer", name: "Refrigerated dryer up to 6 m3/min", flow_m3min: 6, price: 2400, lead_weeks: 2 },
  { sku: "RD-12", type: "dryer", name: "Refrigerated dryer up to 12 m3/min", flow_m3min: 12, price: 3900, lead_weeks: 2 },
  { sku: "RD-24", type: "dryer", name: "Refrigerated dryer up to 24 m3/min", flow_m3min: 24, price: 6800, lead_weeks: 3 },
  { sku: "RD-48", type: "dryer", name: "Refrigerated dryer up to 48 m3/min", flow_m3min: 48, price: 11500, lead_weeks: 4 },
  { sku: "CHL-100", type: "chiller", name: "Air-cooled chiller 100 kW cooling", cooling_kw: 100, price: 38000, lead_weeks: 10 },
  { sku: "CHL-250", type: "chiller", name: "Air-cooled chiller 250 kW cooling", cooling_kw: 250, price: 79000, lead_weeks: 12 },
  { sku: "CHL-500", type: "chiller", name: "Air-cooled chiller 500 kW cooling", cooling_kw: 500, price: 142000, lead_weeks: 14 },
  { sku: "PIPE-50", type: "pipe", name: "Aluminium air pipe DN50 per metre", dn: 50, price: 38, lead_weeks: 2 },
  { sku: "PIPE-80", type: "pipe", name: "Aluminium air pipe DN80 per metre", dn: 80, price: 64, lead_weeks: 2 },
  { sku: "PIPE-100", type: "pipe", name: "Aluminium air pipe DN100 per metre", dn: 100, price: 92, lead_weeks: 2 }
];

const r = (n, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

// ---- unit normalisation -------------------------------------------------
export function toMetric(value, unit) {
  const u = String(unit).toLowerCase().replace(/[³]/g, "3").replace(/\s+/g, "");
  const v = Number(value);
  if (!isFinite(v)) return null;
  const table = {
    // flow -> m3/min
    "cfm": ["flow_m3min", 0.0283168], "m3/min": ["flow_m3min", 1], "m3/h": ["flow_m3min", 1 / 60], "nm3/h": ["flow_m3min", 1 / 60], "l/s": ["flow_m3min", 0.06], "l/min": ["flow_m3min", 0.001],
    // pressure -> bar
    "bar": ["pressure_bar", 1], "barg": ["pressure_bar", 1], "psi": ["pressure_bar", 0.0689476], "psig": ["pressure_bar", 0.0689476], "kpa": ["pressure_bar", 0.01], "mpa": ["pressure_bar", 10],
    // power -> kW
    "kw": ["power_kw", 1], "hp": ["power_kw", 0.7457], "bhp": ["power_kw", 0.7457],
    // cooling -> kW
    "tr": ["cooling_kw", 3.517], "tons": ["cooling_kw", 3.517], "kwr": ["cooling_kw", 1]
  };
  const t = table[u];
  if (!t) return null;
  return { quantity: t[0], value: r(v * t[1], 3), from: `${value} ${unit}` };
}

// ---- RFQ parsing (rules stand in for the language model; the model can call the tools directly) ----
const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const PLACES = ["Dubai", "Abu Dhabi", "Sharjah", "Ajman", "Ras Al Khaimah", "Fujairah", "Al Ain", "Riyadh", "Jeddah", "Dammam", "Muscat", "Doha", "Kuwait", "Manama", "Pune", "Mumbai", "Chennai", "Delhi"];
const TYPE_RE = /\b(compressors?|dryers?|chillers?|pip(?:e|es|ing))\b/i;
const FLOW_RE = /(\d+(?:[.,]\d+)?)\s*(cfm|m3\/min|m³\/min|m3\/h|m³\/h|nm3\/h|nm³\/h|l\/s|l\/min)\b/i;
const PRESS_RE = /(\d+(?:\.\d+)?)\s*(bar[g]?|psi[g]?|kpa|mpa)\b/i;
const POWER_RE = /(\d+(?:\.\d+)?)\s*(kw|hp|bhp)\b(?!\s*(?:cooling|r\b))/i;
const COOL_RE = /(\d+(?:\.\d+)?)\s*(tr|tons? of refrigeration|kwr|kw\s*cooling)\b/i;
const QTY_RE = /\b(\d+|an?|one|two|three|four|five|six|seven|eight|nine|ten)\b(?!\s*(?:kw|hp|bar|psi|cfm|m3|m³|l\/s|tr\b|kpa|mpa|mm|dn|m\b|metres|meters|weeks?|days?|months?))\s*(?:x|nos\.?|units?|pcs\.?|sets?)?\s*(?:of\s+)?(?:[\w\-.,/ ]{0,48}?)\b(compressors?|dryers?|chillers?|pipe|pipes|piping)\b/i;

function typeOf(word) {
  const w = word.toLowerCase();
  if (w.startsWith("compressor")) return "compressor";
  if (w.startsWith("dryer")) return "dryer";
  if (w.startsWith("chiller")) return "chiller";
  return "pipe";
}

export function parseRFQ(text, today = new Date()) {
  const raw = String(text || "");
  const out = { customer: {}, location: null, delivery: { weeks: null, text: null, urgent: false }, items: [], inherited: [], notes: [] };
  const email = raw.match(/[\w.+-]+@[\w-]+\.[\w.]+/);
  if (email) out.customer.email = email[0];
  const sig = raw.match(/(?:best regards|kind regards|regards|best|thanks|thank you|sincerely|cheers)[,\s]*\n\s*([^\n]+)(?:\n\s*([^\n@]+))?/i) || raw.match(/(?:^|\n)\s*-\s*([^\n]+)\s*$/);
  if (sig) {
    const name = sig[1].replace(/[-,]+$/, "").trim();
    if (name && name.length < 60 && !/@/.test(name)) out.customer.name = name.split(/,\s*/)[0];
    const rest = name.includes(",") ? name.split(/,\s*/).slice(1).join(", ") : (sig[2] || "").trim();
    if (rest && rest.length < 70 && !/@/.test(rest)) out.customer.company = rest;
  }
  for (const p of PLACES) if (new RegExp("\\b" + p + "\\b", "i").test(raw)) { out.location = p; break; }
  const wk = raw.match(/within\s+(\d+)\s*(weeks?|days?|months?)/i);
  if (wk) { const n = +wk[1], u = wk[2].toLowerCase(); out.delivery.weeks = u.startsWith("week") ? n : u.startsWith("day") ? Math.ceil(n / 7) : n * 4; out.delivery.text = wk[0]; }
  const dt = raw.match(/\b(?:by|before|on)\s+(\d{1,2}(?:st|nd|rd|th)?\s+[A-Za-z]{3,9}(?:\s+\d{4})?)/i);
  if (dt) {
    out.delivery.text = out.delivery.text || dt[0];
    const d = Date.parse(dt[1].replace(/(st|nd|rd|th)/i, "") + (/\d{4}/.test(dt[1]) ? "" : " " + today.getUTCFullYear()));
    if (isFinite(d)) { let w = (d - today.getTime()) / (7 * 86400000); if (w < -1) w += 52; out.delivery.weeks = out.delivery.weeks ?? Math.max(0, Math.round(w * 10) / 10); }
  }
  if (/\b(asap|urgent|immediately|as soon as possible)\b/i.test(raw)) out.delivery.urgent = true;

  const sentences = raw.split(/(?<=[.!?])\s+|\n+/).map(s => s.trim()).filter(Boolean);
  const globals = {};
  const grab = (s) => {
    const o = {}; let m;
    if ((m = s.match(FLOW_RE))) o.flow = toMetric(m[1].replace(",", "."), m[2]);
    if ((m = s.match(PRESS_RE))) o.pressure = toMetric(m[1], m[2]);
    if ((m = s.match(COOL_RE))) o.cooling = toMetric(m[1], m[2].toLowerCase().includes("kw") ? "kwr" : "tr");
    if ((m = s.match(POWER_RE)) && !o.cooling) o.power = toMetric(m[1], m[2]);
    return o;
  };
  for (const s of sentences) {
    const tm = s.match(TYPE_RE);
    if (!tm) { const g = grab(s); Object.assign(globals, g); continue; }
    // one sentence can list several items: "1 compressor and 120 m of DN80 pipe"
    const parts = s.split(/\s+(?:and|plus|also|along with)\s+(?=(?:\d+|an?|one|two|three|four|five|six|seven|eight|nine|ten)\b)/i);
    for (const part of parts.length > 1 ? parts : [s]) {
      const pm = part.match(TYPE_RE);
      if (!pm) continue;
      const type = typeOf(pm[1]);
      const it = { type, qty: 1, qtyAssumed: true, source: part };
      const q = part.match(QTY_RE);
      if (q) { const v = q[1].toLowerCase(); it.qty = NUM[v] ?? parseInt(v, 10); it.qtyAssumed = false; }
      Object.assign(it, grab(part));
      if (type === "pipe") {
        const dn = part.match(/DN\s?(\d+)/i); if (dn) it.dn = +dn[1];
        const len = part.match(/(\d+(?:\.\d+)?)\s*(?:m|metres|meters|mtr)\b/i); if (len) it.length_m = +len[1];
      }
      out.items.push(it);
    }
  }
  // inherit job-wide specs written in other sentences
  out.items.forEach(it => {
    if (it.type === "compressor") {
      if (!it.pressure && globals.pressure) { it.pressure = globals.pressure; out.inherited.push(`Pressure ${globals.pressure.from} applied to the ${it.type}`); }
      if (!it.flow && !it.power && globals.flow) { it.flow = globals.flow; out.inherited.push(`Flow ${globals.flow.from} applied to the ${it.type}`); }
    }
  });
  return out;
}

// ---- product matching ----------------------------------------------------
export function findProducts(spec) {
  const type = spec.type, qty = spec.qty || 1;
  const issues = [], matches = [];
  const list = CATALOG.filter(p => p.type === type);
  const push = (p, fit, notes = [], score = 0) => matches.push({ sku: p.sku, name: p.name, price: p.price, lead_weeks: p.lead_weeks, fit, notes, score });
  if (type === "compressor") {
    const bar = spec.pressure_bar, flow = spec.flow_m3min, kw = spec.power_kw;
    let pool = list.filter(p => bar == null || p.max_bar >= bar);
    if (bar != null && !pool.length) { issues.push(`No compressor in the catalog reaches ${bar} bar.`); return { matches, issues }; }
    if (flow != null) {
      const ok = pool.filter(p => p.flow_m3min >= flow).sort((a, b) => a.flow_m3min - b.flow_m3min);
      if (!ok.length) { issues.push(`Nothing in the catalog delivers ${flow} m3/min at ${bar ?? "the stated"} bar from a single unit.`); return { matches, issues }; }
      ok.slice(0, 2).forEach((p, i) => {
        const margin = r((p.flow_m3min / flow - 1) * 100, 0);
        const notes = [];
        if (i === 0 && margin > 60) notes.push("Large margin over the stated flow. Confirm the demand figure.");
        if (kw != null && Math.abs(p.power_kw - kw) / kw > 0.15) notes.push(`ASK: The request lists ${kw} kW and ${flow} m3/min, which do not match. A unit that delivers ${flow} m3/min is ${p.power_kw} kW (${p.sku}). Which figure is right?`);
        push(p, `${p.flow_m3min} m3/min, ${margin}% above the ${flow} m3/min asked`, notes, 100 - i * 10);
      });
      const short = pool.filter(p => p.flow_m3min < flow).sort((a, b) => b.flow_m3min - a.flow_m3min)[0];
      if (short && (flow - short.flow_m3min) / flow < 0.08) issues.push(`${short.sku} is only ${r((1 - short.flow_m3min / flow) * 100, 1)}% short of the flow asked. Ask if that is acceptable.`);
    } else if (kw != null) {
      const near = pool.slice().sort((a, b) => Math.abs(a.power_kw - kw) - Math.abs(b.power_kw - kw))[0];
      if (near) push(near, `${near.power_kw} kW, delivers ${near.flow_m3min} m3/min`, near.power_kw !== kw ? [`Nearest size to the ${kw} kW asked.`] : [], 90);
      if (!matches.length) issues.push("No match found for that power.");
    } else issues.push("Needs either the air flow or the motor power to pick a compressor.");
    if (qty > 1 && flow != null) issues.push(`Assuming ${flow} m3/min is needed per unit. If it is the total for ${qty} units, each can be smaller.`);
  } else if (type === "dryer") {
    const flow = spec.flow_m3min;
    if (flow == null) { issues.push("Needs the compressor flow the dryer will treat."); return { matches, issues }; }
    const ok = list.filter(p => p.flow_m3min >= flow).sort((a, b) => a.flow_m3min - b.flow_m3min)[0];
    if (!ok) issues.push(`Nothing in the catalog treats ${flow} m3/min.`); else push(ok, `Treats up to ${ok.flow_m3min} m3/min`, [], 100);
  } else if (type === "chiller") {
    const kw = spec.cooling_kw;
    if (kw == null) { issues.push("Needs the cooling duty in kW or tons of refrigeration."); return { matches, issues }; }
    const ok = list.filter(p => p.cooling_kw >= kw).sort((a, b) => a.cooling_kw - b.cooling_kw)[0];
    if (!ok) issues.push(`Nothing in the catalog reaches ${kw} kW cooling.`); else push(ok, `${ok.cooling_kw} kW cooling for the ${kw} kW asked`, [], 100);
  } else if (type === "pipe") {
    if (spec.dn == null) { issues.push("Needs the pipe size (DN)."); return { matches, issues }; }
    const ok = list.filter(p => p.dn >= spec.dn).sort((a, b) => a.dn - b.dn)[0];
    if (!ok) issues.push(`No pipe at or above DN${spec.dn}.`); else push(ok, ok.dn === spec.dn ? `DN${ok.dn}` : `DN${ok.dn} (next size above DN${spec.dn})`, [], 100);
    if (spec.length_m == null) issues.push("Needs the pipe length in metres.");
  }
  return { matches, issues };
}

// ---- quote ---------------------------------------------------------------
export function buildQuote({ customer = {}, lines = [], requestedWeeks = null, vatPct = 5, discounts = [[100000, 5], [50000, 3]] }) {
  const items = [], flags = [];
  lines.forEach(l => {
    const p = CATALOG.find(x => x.sku === l.sku);
    if (!p) { flags.push(`Unknown SKU ${l.sku}.`); return; }
    const qty = p.type === "pipe" ? (l.length_m ?? l.qty ?? 0) : (l.qty ?? 1);
    if (!(qty > 0)) { flags.push(`Quantity for ${p.sku} must be above zero.`); return; }
    items.push({ sku: p.sku, name: p.name, unit: p.type === "pipe" ? "metre" : "each", qty, unit_price: p.price, line_total: r(qty * p.price), lead_weeks: p.lead_weeks });
  });
  const subtotal = r(items.reduce((s, i) => s + i.line_total, 0));
  const rule = discounts.slice().sort((a, b) => b[0] - a[0]).find(d => subtotal >= d[0]);
  const discount = rule ? r(subtotal * rule[1] / 100) : 0;
  const net = r(subtotal - discount), vat = r(net * vatPct / 100);
  const lead = items.length ? Math.max(...items.map(i => i.lead_weeks)) : 0;
  if (requestedWeeks != null && lead > requestedWeeks) flags.push(`Customer wants delivery in about ${requestedWeeks} weeks but the longest lead time is ${lead} weeks.`);
  return { customer, items, subtotal, discount_pct: rule ? rule[1] : 0, discount, net, vat_pct: vatPct, vat, total: r(net + vat), currency: "USD", lead_weeks: lead, validity_days: 30, terms: "Sample terms: 50% with order, balance before delivery.", flags };
}

// ---- gaps and questions ----------------------------------------------------
export function rfqGaps(parsed) {
  const questions = [], assumptions = [];
  if (!parsed.items.length) questions.push("Which equipment do you need (compressor, dryer, chiller or piping)?");
  parsed.items.forEach((it, i) => {
    const tag = `Item ${i + 1} (${it.type})`;
    if (it.qtyAssumed && it.type !== "pipe") assumptions.push(`${tag}: quantity not stated, assumed 1.`);
    if (it.type === "compressor") {
      if (!it.flow && !it.power) questions.push(`${tag}: what air flow (m3/min or cfm) or motor power do you need?`);
      if (!it.pressure) questions.push(`${tag}: what working pressure do you need (bar or psi)?`);
    }
    if (it.type === "dryer" && !it.flow) assumptions.push(`${tag}: will be sized to the compressor.`);
    if (it.type === "chiller" && !it.cooling) questions.push(`${tag}: what cooling duty do you need (kW or TR)?`);
    if (it.type === "pipe") { if (!it.dn) questions.push(`${tag}: which pipe size (DN)?`); if (!it.length_m) questions.push(`${tag}: how many metres?`); }
  });
  if (!parsed.location) questions.push("Where should the equipment be delivered?");
  if (parsed.delivery.weeks == null && !parsed.delivery.urgent) questions.push("When do you need delivery?");
  if (parsed.delivery.urgent && parsed.delivery.weeks == null) questions.push("You mentioned urgency. What is the latest date you can accept?");
  return { questions, assumptions, needsHuman: questions.length > 2 || parsed.items.length === 0 };
}

// ---- CRM payload (shape modelled on Zoho CRM Deals; check field names against your layout) ----
export function zohoPayload(parsed, quote) {
  return { module: "Deals", data: [{
    Deal_Name: `RFQ ${parsed.customer.company || parsed.customer.name || "unknown"} ${new Date().toISOString().slice(0, 10)}`,
    Account_Name: parsed.customer.company || null, Contact_Name: parsed.customer.name || null, Email: parsed.customer.email || null,
    Amount: quote ? quote.total : null, Stage: "Qualification", Lead_Source: "Email RFQ", Delivery_Location: parsed.location || null,
    Description: parsed.items.map(i => `${i.qty} x ${i.type}`).join(", "),
    Quote_Lines: quote ? quote.items.map(i => ({ sku: i.sku, qty: i.qty, unit_price: i.unit_price })) : [],
    Needs_Human_Review: quote ? quote.flags.length > 0 : true
  }] };
}

export function hoursSaved({ manualMinutes = 45, reviewMinutes = 8, rfqsPerWeek = 10 }) {
  const perRfq = Math.max(0, manualMinutes - reviewMinutes);
  return { minutes_per_rfq: perRfq, hours_per_week: r(perRfq * rfqsPerWeek / 60, 1) };
}

// ---- one call that runs the whole workflow (used by the demo) ----
export function runWorkflow(text, today = new Date()) {
  const parsed = parseRFQ(text, today);
  const trail = [{ step: "parse_rfq", detail: `${parsed.items.length} item(s) found` }];
  const lines = [], issues = [];
  let comp = null;
  parsed.items.forEach(it => {
    const spec = { type: it.type, qty: it.qty, flow_m3min: it.flow?.value, pressure_bar: it.pressure?.value, power_kw: it.power?.value, cooling_kw: it.cooling?.value, dn: it.dn, length_m: it.length_m };
    if (it.type === "dryer" && comp) spec.flow_m3min = spec.flow_m3min ?? comp.flow_m3min;
    const res = findProducts(spec);
    trail.push({ step: "find_products", detail: `${it.type}: ${res.matches.length ? res.matches[0].sku : "no match"}` });
    issues.push(...res.issues.map(m => `${it.type}: ${m}`));
    it.match = res;
    if (res.matches[0]) {
      const p = CATALOG.find(x => x.sku === res.matches[0].sku);
      lines.push({ sku: p.sku, qty: it.qty, length_m: it.length_m });
      if (it.type === "compressor") comp = p;
    }
  });
  const gaps = rfqGaps(parsed);
  parsed.items.forEach(it => (it.match?.matches[0]?.notes || []).filter(n => n.startsWith("ASK: ")).forEach(n => { gaps.questions.push(n.slice(5)); gaps.needsHuman = true; }));
  const quote = lines.length ? buildQuote({ customer: parsed.customer, lines, requestedWeeks: parsed.delivery.weeks }) : null;
  if (quote) { trail.push({ step: "build_quote", detail: `total ${quote.total} ${quote.currency}` }); if (quote.flags.length) gaps.needsHuman = true; }
  trail.push({ step: "rfq_gaps", detail: `${gaps.questions.length} question(s)` });
  const payload = zohoPayload(parsed, quote);
  trail.push({ step: "zoho_payload", detail: "ready, not sent" });
  return { parsed, quote, gaps, issues, payload, trail };
}

export function replyDraft(res) {
  const { parsed, quote, gaps, issues } = res;
  const name = parsed.customer.name ? parsed.customer.name.split(" ")[0] : "there";
  const L = [`Hi ${name},`, "", "Thank you for your enquiry."];
  if (quote) {
    L.push("", "Here is a draft quotation based on what we understood:");
    quote.items.forEach(i => L.push(`- ${i.qty} x ${i.name} (${i.sku}): ${i.line_total.toLocaleString("en-US")} USD`));
    if (quote.discount) L.push(`- Volume discount ${quote.discount_pct}%: -${quote.discount.toLocaleString("en-US")} USD`);
    L.push(`- VAT ${quote.vat_pct}%: ${quote.vat.toLocaleString("en-US")} USD`, `Total: ${quote.total.toLocaleString("en-US")} USD. Estimated delivery ${quote.lead_weeks} weeks. Valid ${quote.validity_days} days.`);
  }
  if (gaps.questions.length) { L.push("", "To confirm the quotation, could you tell us:"); gaps.questions.forEach(q => L.push("- " + q.replace(/^Item \d+ \(\w+\): /, ""))); }
  if (!quote) L.push("", "We will prepare the quotation as soon as we have those details.");
  L.push("", "Kind regards");
  return L.join("\n");
}

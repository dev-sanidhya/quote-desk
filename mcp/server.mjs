#!/usr/bin/env node
// Quote Desk MCP server. The model reads the customer's email and decides what was asked;
// these tools do the parts that must be exact: unit conversion, product matching, prices, totals.
// Nothing here calls the network. The catalog in ../core.js is sample data.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { CATALOG, toMetric, parseRFQ, findProducts, buildQuote, rfqGaps, zohoPayload } from "../core.js";

const server = new McpServer({ name: "quote-desk", version: "0.1.0" });
const text = (obj) => ({ content: [{ type: "text", text: JSON.stringify(obj, null, 2) }] });
const fail = (msg) => ({ isError: true, content: [{ type: "text", text: msg }] });

const itemShape = {
  type: z.enum(["compressor", "dryer", "chiller", "pipe"]).describe("Kind of equipment"),
  qty: z.number().int().positive().optional().describe("Number of units. Leave out if the customer did not say."),
  flow_m3min: z.number().positive().optional().describe("Air flow in m3/min (convert first with convert_units)"),
  pressure_bar: z.number().positive().optional().describe("Working pressure in bar"),
  power_kw: z.number().positive().optional().describe("Motor power in kW"),
  cooling_kw: z.number().positive().optional().describe("Cooling duty in kW"),
  dn: z.number().int().positive().optional().describe("Pipe size, DN number"),
  length_m: z.number().positive().optional().describe("Pipe length in metres")
};

server.registerTool("convert_units", {
  description: "Convert one value to the catalog's units: flow to m3/min, pressure to bar, power or cooling to kW. Supports cfm, m3/h, l/s, psi, kPa, MPa, hp, TR.",
  inputSchema: { value: z.number(), unit: z.string().describe("For example cfm, psi, hp, TR, m3/h") }
}, async ({ value, unit }) => {
  const r = toMetric(value, unit);
  return r ? text(r) : fail(`Unknown unit "${unit}".`);
});

server.registerTool("find_products", {
  description: "Pick catalog products that satisfy a spec. Returns ranked matches with price and lead time, plus issues such as no unit reaching the pressure or a mismatch between power and flow. Always use this instead of guessing a SKU.",
  inputSchema: itemShape
}, async (args) => text(findProducts(args)));

server.registerTool("build_quote", {
  description: "Build a quotation from SKUs and quantities. Prices, discounts, VAT and totals are computed here, so never calculate them yourself. Flags a delivery date the lead time cannot meet.",
  inputSchema: {
    customer: z.object({ name: z.string().optional(), company: z.string().optional(), email: z.string().optional() }).optional(),
    lines: z.array(z.object({ sku: z.string(), qty: z.number().positive().optional(), length_m: z.number().positive().optional() })).min(1),
    requested_weeks: z.number().nonnegative().optional().describe("Delivery time the customer asked for, in weeks")
  }
}, async ({ customer, lines, requested_weeks }) => text(buildQuote({ customer: customer || {}, lines, requestedWeeks: requested_weeks ?? null })));

server.registerTool("rfq_gaps", {
  description: "List what is still missing from an RFQ and the questions to ask the customer, plus assumptions made. Call before replying.",
  inputSchema: {
    items: z.array(z.object(itemShape)),
    location: z.string().optional(),
    delivery_weeks: z.number().nonnegative().optional(),
    urgent: z.boolean().optional()
  }
}, async ({ items, location, delivery_weeks, urgent }) => {
  const parsed = {
    items: items.map(i => ({ type: i.type, qty: i.qty ?? 1, qtyAssumed: i.qty == null, flow: i.flow_m3min ? { value: i.flow_m3min } : null, pressure: i.pressure_bar ? { value: i.pressure_bar } : null, power: i.power_kw ? { value: i.power_kw } : null, cooling: i.cooling_kw ? { value: i.cooling_kw } : null, dn: i.dn, length_m: i.length_m })),
    location: location || null,
    delivery: { weeks: delivery_weeks ?? null, urgent: !!urgent }
  };
  return text(rfqGaps(parsed));
});

server.registerTool("zoho_payload", {
  description: "Build a CRM deal payload (shape modelled on Zoho CRM Deals) from an RFQ and its quote. It only builds the JSON. It does not send anything.",
  inputSchema: {
    customer: z.object({ name: z.string().optional(), company: z.string().optional(), email: z.string().optional() }),
    location: z.string().optional(),
    items: z.array(z.object({ type: z.string(), qty: z.number().optional() })),
    quote: z.any().optional().describe("The object returned by build_quote")
  }
}, async ({ customer, location, items, quote }) => text(zohoPayload({ customer, location: location || null, items: items.map(i => ({ type: i.type, qty: i.qty ?? 1 })) }, quote || null)));

server.registerTool("parse_rfq", {
  description: "Rule-based fallback that extracts items, specs, customer and delivery from raw email text. Prefer reading the email yourself and passing structured specs to the other tools, then compare with this output as a cross-check.",
  inputSchema: { email_text: z.string() }
}, async ({ email_text }) => text(parseRFQ(email_text)));

server.registerTool("list_catalog", {
  description: "List every product in the sample catalog.",
  inputSchema: {}
}, async () => text(CATALOG));

await server.connect(new StdioServerTransport());

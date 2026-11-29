# Quote Desk

An RFQ-to-quote workflow for an equipment supplier, built as one shared core with two front ends: a web demo and an MCP server for Claude.

Live demo: https://rfq-quote-desk.vercel.app

## The idea
Customers send messy enquiry emails ("350 cfm at 110 psi, one compressor plus a dryer, ASAP"). Someone has to read them, convert units, find the right product, price it, spot what is missing and write back.

The rule here: **the model reads, the tools compute.** The language model decides what the customer is asking for. Plain, tested functions do everything that must be exact: unit conversion, product matching, prices, discounts, VAT and delivery checks. A quote can never contain a number the model made up, and anything unclear becomes a question for the customer.

## What it does
- Reads an email and picks out items, quantities, specs, location, delivery and urgency.
- Converts units (cfm, psi, hp, TR, m3/h and more) to the catalog's units before matching.
- Matches products and explains the fit. It also catches conflicts, for example a request for 37 kW delivering 12 m3/min, which do not describe the same machine.
- Builds the quote with discounts and VAT, and flags a delivery date the lead time cannot meet.
- Lists the questions to ask the customer and the assumptions it made, and marks the RFQ "hold for a person" when it should not go out unreviewed.
- Drafts the reply email and builds a CRM record (shape modelled on Zoho CRM Deals). It does not send anything.

## Files
- `core.js`: the pure logic, no dependencies. Replace the sample `CATALOG` with your price list.
- `index.html`: the demo. A simple rule-based reader stands in for the model so it runs without a key.
- `mcp/server.mjs`: the same logic as MCP tools (`convert_units`, `find_products`, `build_quote`, `rfq_gaps`, `zoho_payload`, `parse_rfq`, `list_catalog`).
- `test/core.test.mjs` and `mcp/test-client.mjs`: tests for the core and for the MCP server driven over stdio.

## Run it
```bash
node test/core.test.mjs                       # core tests
cd mcp && npm install && npm test             # MCP server tests
npx serve .                                   # demo at http://localhost:3000
```

Use it from Claude Code:
```bash
claude mcp add quote-desk -- node /path/to/quote-desk/mcp/server.mjs
```
Claude Desktop config:
```json
{ "mcpServers": { "quote-desk": { "command": "node", "args": ["/path/to/quote-desk/mcp/server.mjs"] } } }
```

## Make it real
1. Replace `CATALOG` with the real price list (for example from Zoho Books through its API).
2. Send `zoho_payload` output to the CRM API or an n8n webhook, after a person approves.
3. Add attachments: extract text from PDF RFQs and drawings before the model reads them.
4. Log every quote with what the model proposed and what a person changed, to measure hours saved and errors caught.

## Honest limits
- The catalog, prices, discounts, VAT and terms are made-up sample data.
- The demo's reader is rule-based and handles common phrasing, not every email. In real use the model does the reading and these rules are only a cross-check.
- Delivery weeks from a date use today's date, so results change over time.
- The "time saved" panel uses numbers the user types in. It is a calculator, not a measurement.

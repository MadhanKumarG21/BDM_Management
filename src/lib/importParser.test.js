import test from "node:test"
import assert from "node:assert/strict"
import {
  buildImportRows,
  getEditableTableColumns,
  parseDelimitedText,
  parseImportInput,
  parseSingleColumnValues,
  suggestColumnMappings,
} from "./importParser.js"

test("parses TSV pasted from Excel or Google Sheets", () => {
  const tsv = "Lead Name\tPhone\tStage\nAri Patel\t+91 98765\tNegotiation\nMira Shah\t+91 98123\tWon"
  const result = parseImportInput(tsv)
  assert.equal(result.format, "tsv")
  assert.equal(result.error, "")
  assert.deepEqual(result.headers, ["Lead Name", "Phone", "Stage"])
  assert.equal(result.rows.length, 2)
  assert.deepEqual(result.rows[0], ["Ari Patel", "+91 98765", "Negotiation"])
})

test("parses quoted CSV values properly", () => {
  const csv = 'Project Name,Total Amount,Notes\n"Acme, Inc.",120000,"Line 1\nLine 2"'
  const rows = parseDelimitedText(csv, ",")
  assert.equal(rows.length, 2)
  assert.deepEqual(rows[1], ["Acme, Inc.", "120000", "Line 1\nLine 2"])
})

test("parses JSON array of objects", () => {
  const json = JSON.stringify([
    { "Lead Name": "Dev Rao", Phone: "99999", Stage: "Won" },
    { "Lead Name": "Kavya", Stage: "Contacted" },
  ])
  const result = parseImportInput(json)
  assert.equal(result.format, "json")
  assert.equal(result.error, "")
  assert.deepEqual(result.headers, ["Lead Name", "Phone", "Stage"])
  assert.deepEqual(result.rows[1], ["Kavya", "", "Contacted"])
})

test("suggests mappings and builds normalized rows with computed balance", () => {
  const tableColumns = [
    { name: "Project Name", type: "text" },
    { name: "Total Amount", type: "currency" },
    { name: "Received Amount", type: "currency" },
    { name: "Balance Amount", type: "currency" },
    { name: "Created Date", type: "date", system: "createdDate" },
  ]
  const mappings = suggestColumnMappings(["project_name", "Total Amount", "Received Amount"], tableColumns, true)
  assert.deepEqual(mappings, ["Project Name", "Total Amount", "Received Amount"])

  const { rows, warnings } = buildImportRows({
    headers: ["project_name", "Total Amount", "Received Amount"],
    rawRows: [["Alpha Site", "₹1,50,000", "50000"]],
    mappings,
    tableColumns,
    template: "payments",
  })

  assert.equal(warnings.length, 0)
  assert.equal(rows.length, 1)
  assert.equal(rows[0]["Project Name"], "Alpha Site")
  assert.equal(rows[0]["Total Amount"], 150000)
  assert.equal(rows[0]["Received Amount"], 50000)
  assert.equal(rows[0]["Balance Amount"], 100000)
})

test("parses single-column newline paste", () => {
  const values = parseSingleColumnValues("\nAri\nMira\nDev\n\n")
  assert.deepEqual(values, ["Ari", "Mira", "Dev"])
})

test("imports currency, date, dropdown, and skipped values from dummy CSV data", () => {
  const parsed = parseImportInput(
    'Lead Name,Phone,Source,Follow-up Date\n"Acme, Inc.",9876543210,Referral,2026-12-31',
    { format: "csv", hasHeader: true },
  )
  const tableColumns = [
    { name: "Lead Name", type: "text" },
    { name: "Phone", type: "phone" },
    { name: "Source", type: "dropdown", options: ["Referral", "Website"] },
    { name: "Follow-up Date", type: "date" },
  ]
  const mappings = ["Lead Name", "Phone", "Source", "Follow-up Date"]
  const { rows, warnings } = buildImportRows({
    headers: parsed.headers,
    rawRows: parsed.rows,
    mappings,
    tableColumns,
    template: "leads",
  })

  assert.equal(parsed.error, "")
  assert.equal(warnings.length, 0)
  assert.deepEqual(rows, [{
    "Lead Name": "Acme, Inc.",
    Phone: "9876543210",
    Source: "Referral",
    "Follow-up Date": "2026-12-31",
  }])
})

test("builds project duration and rejects malformed date values", () => {
  const tableColumns = [
    { name: "Project Name", type: "text" },
    { name: "Start Date", type: "date" },
    { name: "End Date", type: "date" },
    { name: "Duration of Work", type: "text", computed: true },
  ]
  const parsed = parseImportInput(
    "Project Name\tStart Date\tEnd Date\nAlpha\t2026-10-22\t2026-12-31\nBeta\tbad-date\t2026-12-31",
  )
  const mappings = suggestColumnMappings(parsed.headers, tableColumns, true)
  const { rows, warnings } = buildImportRows({
    headers: parsed.headers,
    rawRows: parsed.rows,
    mappings,
    tableColumns,
    template: "projects",
  })

  assert.equal(rows.length, 2)
  assert.equal(rows[0]["Duration of Work"], "2 months 10 days")
  assert.equal(rows[1]["Start Date"], "bad-date")
  assert.equal(warnings.length, 1)
})

test("excludes system and computed columns from editable import targets", () => {
  const editable = getEditableTableColumns([
    { name: "Title", type: "text" },
    { name: "Balance Amount", type: "currency", computed: true },
    { name: "Created Date", type: "date", system: "createdDate" },
    { name: "ID", type: "text" },
  ])
  assert.deepEqual(editable.map((col) => col.name), ["Title"])
})

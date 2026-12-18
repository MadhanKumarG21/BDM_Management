import assert from "node:assert/strict"
import test from "node:test"
import {
  calculateBalanceAmount,
  getOptionColor,
  hasBalanceCalculation,
  normalizeOptionColors,
  TEMPLATES,
  validateName,
} from "./templates.js"

test("calculates balances for payment and invoice columns", () => {
  const paymentColumns = TEMPLATES.payments.columns
  const invoiceColumns = TEMPLATES.invoices.columns
  const financeColumns = TEMPLATES.finance.columns

  assert.equal(calculateBalanceAmount({ "Total Amount": 150000, "Received Amount": 45000 }, paymentColumns), 105000)
  assert.equal(calculateBalanceAmount({ Amount: 5500, "Received Amount": 0 }, invoiceColumns), 5500)
  assert.equal(calculateBalanceAmount({ Amount: 150000, "Received Amount": 45000, Status: "Paid" }, invoiceColumns), 0)
  assert.equal(calculateBalanceAmount({ "Total Amount": 8000, "Received Amount": 3000 }, financeColumns), 5000)
})

test("does not compute a balance without amount, received, and balance columns", () => {
  assert.equal(hasBalanceCalculation(TEMPLATES.invoices.columns), true)
  assert.equal(calculateBalanceAmount({ Amount: 100 }, [{ name: "Amount" }]), null)
})

test("keeps valid colors only for current dropdown options", () => {
  assert.deepEqual(
    normalizeOptionColors(["Open", "Closed"], {
      Open: "#12aBcF",
      Closed: "red",
      Removed: "#123456",
    }),
    { Open: "#12aBcF" },
  )
  assert.deepEqual(normalizeOptionColors(["Open"], []), {})
  assert.equal(getOptionColor(Object.create({ Open: "#123456" }), "Open"), "")
  assert.equal(getOptionColor({ Open: "#123456" }, "Open"), "#123456")
})

test("quotation template has valid columns and dropdown options", () => {
  const quotation = TEMPLATES.quotation
  assert.equal(quotation.label, "Quotation")
  assert.deepEqual(
    quotation.columns.map((c) => ({ name: c.name, type: c.type })),
    [
      { name: "Quotation Name", type: "text" },
      { name: "Quotation Created Date", type: "date" },
      { name: "Category - Domain", type: "dropdown" },
    ],
  )
  assert.deepEqual(quotation.columns[2].options, [
    "Web-Android-iOS",
    "Marketing",
    "Website",
    "Web",
    "Android",
    "iOS",
  ])

  for (const tpl of Object.values(TEMPLATES)) {
    const seen = []
    for (const col of tpl.columns) {
      assert.equal(validateName(col.name, "Column name", seen, 80), "")
      seen.push(col.name)
    }
  }
})

import { isValidBusinessDate, normalizeDateValue } from "./dates"
import { calculateBalanceAmount } from "./templates"

function daysBetween(date, today) {
  const [year, month, day] = date.split("-").map(Number)
  const [todayYear, todayMonth, todayDay] = today.split("-").map(Number)
  const targetTime = Date.UTC(year, month - 1, day)
  const todayTime = Date.UTC(todayYear, todayMonth - 1, todayDay)
  return Math.floor((targetTime - todayTime) / 86400000)
}

export function buildReminders(tables, rowsBySheet, today) {
  const reminders = []

  tables.forEach((table) => {
    const rows = rowsBySheet[table.sheetName] || []
    rows.forEach((row) => {
      if (table.template === "leads") {
        const dueDate = normalizeDateValue(row["Follow-up Date"])
        const daysUntil = isValidBusinessDate(dueDate) ? daysBetween(dueDate, today) : null
        const isOpen = !["Won", "Lost"].includes(String(row.Stage || ""))
        if (isOpen && daysUntil !== null && daysUntil <= 7) {
          reminders.push({
            id: String(row.ID),
            kind: "lead",
            subject: String(row["Lead Name"] || "Unnamed lead"),
            dueDate,
            daysUntil,
            domain: table.domain,
            table: table.table,
            sheetName: table.sheetName,
          })
        }
      }

      if (table.template === "payments" || table.template === "finance") {
        const dueDate = normalizeDateValue(row["Next Payment Date"] || row["Due Date"])
        const daysUntil = isValidBusinessDate(dueDate) ? daysBetween(dueDate, today) : null
        const amount = calculateBalanceAmount(row, table.columns || []) ??
          (row["Balance Amount"] !== undefined && row["Balance Amount"] !== ""
            ? Number(row["Balance Amount"])
            : (Number(row["Total Amount"]) || 0) - (Number(row["Received Amount"]) || 0))
        if (amount > 0 && daysUntil !== null && daysUntil <= 7) {
          reminders.push({
            id: String(row.ID),
            kind: "payment",
            subject: String(row["Project Name"] || "Unnamed project"),
            dueDate,
            daysUntil,
            amount,
            domain: table.domain,
            table: table.table,
            sheetName: table.sheetName,
          })
        }
      }
    })
  })

  return reminders.sort((a, b) => a.daysUntil - b.daysUntil || a.subject.localeCompare(b.subject))
}

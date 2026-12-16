import { daysUntil, isValidBusinessDate, normalizeDateValue, todayDateString } from "./dates"
import { calculateBalanceAmount } from "./templates"

export const EMPTY_FILTERS = {
  dropdowns: {}, // { [colName]: string[] }
  dates: {},     // { [colName]: { preset?: string, from?: string, to?: string } }
  ranges: {},    // { [colName]: { min?: string, max?: string } }
  texts: {},     // { [colName]: string }
  quick: [],     // string[] of active quick filter ids
}

export function addDays(dateStr, delta) {
  const d = new Date(`${dateStr}T00:00:00`)
  d.setDate(d.getDate() + delta)
  return normalizeDateValue(d)
}

export function resolveDatePresetRange(preset) {
  const today = todayDateString()
  const now = new Date(`${today}T00:00:00`)

  if (preset === "today") return { from: today, to: today }
  if (preset === "tomorrow") {
    const t = addDays(today, 1)
    return { from: t, to: t }
  }
  if (preset === "next7") return { from: today, to: addDays(today, 7) }
  if (preset === "thisWeek") {
    const day = now.getDay()
    const start = addDays(today, -day)
    const end = addDays(start, 6)
    return { from: start, to: end }
  }
  if (preset === "thisMonth") {
    const y = now.getFullYear()
    const m = String(now.getMonth() + 1).padStart(2, "0")
    const lastDay = new Date(y, now.getMonth() + 1, 0).getDate()
    return { from: `${y}-${m}-01`, to: `${y}-${m}-${String(lastDay).padStart(2, "0")}` }
  }
  if (preset === "lastMonth") {
    const d = new Date(now.getFullYear(), now.getMonth() - 1, 1)
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, "0")
    const lastDay = new Date(y, d.getMonth() + 1, 0).getDate()
    return { from: `${y}-${m}-01`, to: `${y}-${m}-${String(lastDay).padStart(2, "0")}` }
  }
  if (preset === "overdue") {
    return { from: "", to: addDays(today, -1) }
  }
  return { from: "", to: "" }
}

export function getQuickFilterDefs(template) {
  if (template === "payments" || template === "finance") {
    return [
      { id: "hasBalance", label: "Has Balance", tone: "amber" },
      { id: "fullyPaid", label: "Fully Paid", tone: "teal" },
      { id: "dueThisWeek", label: "Due this week", tone: "amber" },
      { id: "overdue", label: "Overdue", tone: "red" },
    ]
  }
  if (template === "projects") {
    return [
      { id: "activeOnly", label: "Active only", tone: "indigo" },
      { id: "finishingThisMonth", label: "Finishing this month", tone: "amber" },
      { id: "longRunning", label: "Long-running (>90d)", tone: "indigo" },
    ]
  }
  if (template === "leads") {
    return [
      { id: "todayFollowUps", label: "Today's follow-ups", tone: "amber" },
      { id: "needsFollowUp", label: "Needs follow-up", tone: "amber" },
      { id: "hotNegotiation", label: "Hot (Negotiation)", tone: "indigo" },
      { id: "noFollowUp", label: "No follow-up date", tone: "slate" },
    ]
  }
  return []
}

function getRowBalance(row, columns) {
  const computed = calculateBalanceAmount(row, columns)
  if (computed !== null) return computed
  if (row["Balance Amount"] !== undefined && row["Balance Amount"] !== "") {
    return Number(row["Balance Amount"]) || 0
  }
  return (Number(row["Total Amount"]) || 0) - (Number(row["Received Amount"]) || 0)
}

export function applyAllFilters(rows, columns, template, search, filters) {
  const today = todayDateString()
  const query = search.trim().toLowerCase()

  return rows.filter((row) => {
    // 1. Global search across all columns
    if (query) {
      const hay = columns.map((c) => String(row[c.name] ?? "")).join(" ").toLowerCase()
      if (!hay.includes(query)) return false
    }

    // 2. Dropdown multi-selects
    for (const [colName, selected] of Object.entries(filters.dropdowns || {})) {
      if (selected && selected.length > 0) {
        if (!selected.includes(String(row[colName] ?? ""))) return false
      }
    }

    // 3. Date ranges
    for (const [colName, cfg] of Object.entries(filters.dates || {})) {
      if (!cfg) continue
      const range = cfg.preset && cfg.preset !== "custom" ? resolveDatePresetRange(cfg.preset) : cfg
      if (!range.from && !range.to) continue
      const val = normalizeDateValue(row[colName])
      if (!isValidBusinessDate(val)) return false
      if (range.from && val < range.from) return false
      if (range.to && val > range.to) return false
    }

    // 4. Number / Currency ranges
    for (const [colName, cfg] of Object.entries(filters.ranges || {})) {
      if (!cfg) continue
      const hasMin = cfg.min !== "" && cfg.min !== undefined
      const hasMax = cfg.max !== "" && cfg.max !== undefined
      if (!hasMin && !hasMax) continue
      const num =
        ["payments", "finance"].includes(template) && colName === "Balance Amount"
          ? getRowBalance(row, columns)
          : Number(row[colName])
      if (!Number.isFinite(num)) return false
      if (hasMin && num < Number(cfg.min)) return false
      if (hasMax && num > Number(cfg.max)) return false
    }

    // 5. Text contains
    for (const [colName, needle] of Object.entries(filters.texts || {})) {
      if (needle && needle.trim()) {
        const val = String(row[colName] ?? "").toLowerCase()
        if (!val.includes(needle.trim().toLowerCase())) return false
      }
    }

    // 6. Template quick filters
    for (const qId of filters.quick || []) {
      if (template === "payments" || template === "finance") {
        const bal = getRowBalance(row, columns)
        const dueDays = daysUntil(row["Next Payment Date"] || row["Due Date"])
        if (qId === "hasBalance" && bal <= 0) return false
        if (qId === "fullyPaid" && bal !== 0) return false
        if (qId === "dueThisWeek" && (dueDays === null || dueDays < 0 || dueDays > 7 || bal <= 0)) return false
        if (qId === "overdue" && (dueDays === null || dueDays >= 0 || bal <= 0)) return false
      } else if (template === "projects") {
        if (qId === "activeOnly" && row.Status !== "In Progress") return false
        if (qId === "finishingThisMonth") {
          const end = normalizeDateValue(row["End Date"])
          const { from, to } = resolveDatePresetRange("thisMonth")
          if (!isValidBusinessDate(end) || end < from || end > to) return false
        }
        if (qId === "longRunning") {
          const start = normalizeDateValue(row["Start Date"])
          const end = normalizeDateValue(row["End Date"]) || today
          if (!isValidBusinessDate(start)) return false
          const diff = (new Date(`${end}T00:00:00`).getTime() - new Date(`${start}T00:00:00`).getTime()) / 86400000
          if (diff <= 90) return false
        }
      } else if (template === "leads") {
        const fDate = normalizeDateValue(row["Follow-up Date"])
        const isOpen = !["Won", "Lost"].includes(String(row.Stage || ""))
        if (qId === "todayFollowUps" && (fDate !== today || !isOpen)) return false
        if (qId === "needsFollowUp" && (!isValidBusinessDate(fDate) || fDate > today || !isOpen)) return false
        if (qId === "hotNegotiation" && row.Stage !== "Negotiation") return false
        if (qId === "noFollowUp" && fDate !== "") return false
      }
    }

    return true
  })
}

export function sortRows(rows, columns, sort) {
  if (!sort?.column) return rows
  const col = columns.find((c) => c.name === sort.column)
  const dir = sort.dir === "desc" ? -1 : 1
  return [...rows].sort((a, b) => {
    const va = a[sort.column]
    const vb = b[sort.column]
    if (col?.type === "number" || col?.type === "currency") {
      return ((Number(va) || 0) - (Number(vb) || 0)) * dir
    }
    return String(va ?? "").localeCompare(String(vb ?? ""), undefined, { numeric: true }) * dir
  })
}

export function countActiveFilters(filters, search) {
  let count = search.trim() ? 1 : 0
  Object.values(filters.dropdowns || {}).forEach((arr) => {
    if (arr?.length) count += 1
  })
  Object.values(filters.dates || {}).forEach((cfg) => {
    if (cfg?.preset || cfg?.from || cfg?.to) count += 1
  })
  Object.values(filters.ranges || {}).forEach((cfg) => {
    if ((cfg?.min !== undefined && cfg?.min !== "") || (cfg?.max !== undefined && cfg?.max !== "")) count += 1
  })
  Object.values(filters.texts || {}).forEach((t) => {
    if (t?.trim()) count += 1
  })
  count += (filters.quick || []).length
  return count
}

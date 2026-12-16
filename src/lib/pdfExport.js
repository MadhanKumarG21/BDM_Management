import { jsPDF } from "jspdf"
import autoTable from "jspdf-autotable"
import { computeDurationText, displayDate } from "./dates"
import { getQuickFilterDefs } from "./filters"
import { calculateBalanceAmount, formatNumberIN } from "./templates"

const DATE_PRESET_LABELS = {
  today: "Today",
  tomorrow: "Tomorrow",
  next7: "Next 7 days",
  thisWeek: "This week",
  thisMonth: "This month",
  lastMonth: "Last month",
  overdue: "Overdue",
}

function getFilterSummary(filters, search, columns, template) {
  const active = []
  if (search.trim()) active.push(`Search: "${search.trim()}"`)

  Object.entries(filters.dropdowns || {}).forEach(([name, values]) => {
    if (values?.length) active.push(`${name}: ${values.join(", ")}`)
  })

  Object.entries(filters.dates || {}).forEach(([name, config]) => {
    if (!config) return
    const preset = DATE_PRESET_LABELS[config.preset]
    if (preset) {
      active.push(`${name}: ${preset}`)
    } else if (config.from || config.to) {
      active.push(`${name}: ${config.from || "any"} to ${config.to || "any"}`)
    }
  })

  Object.entries(filters.ranges || {}).forEach(([name, range]) => {
    if (!range || (range.min === "" && range.max === "") ||
      (range.min === undefined && range.max === undefined)) return
    const column = columns.find((item) => item.name === name)
    const format = (value) => {
      if (value === undefined || value === "") return "any"
      const formatted = formatNumberIN(value)
      return column?.type === "currency" ? `INR ${formatted}` : formatted
    }
    active.push(`${name}: ${format(range.min)} to ${format(range.max)}`)
  })

  Object.entries(filters.texts || {}).forEach(([name, value]) => {
    if (value?.trim()) active.push(`${name} contains "${value.trim()}"`)
  })

  const quickLabels = new Map(getQuickFilterDefs(template).map((filter) => [filter.id, filter.label]))
  ;(filters.quick || []).forEach((id) => active.push(quickLabels.get(id) || id))

  return active.length ? active.join(" | ") : "No filters (all records)"
}

function getCellValue(row, column, template, columns) {
  const { name, type } = column
  let value = row[name]

  if (name === "Balance Amount") {
    value = calculateBalanceAmount(row, columns) ?? value
    if (["payments", "finance", "invoices"].includes(template) && (value === undefined || value === "")) {
      value = (Number(row["Total Amount"]) || 0) - (Number(row["Received Amount"]) || 0)
    }
  }
  if (template === "projects" && name === "Duration of Work") {
    value = computeDurationText(row["Start Date"], row["End Date"]) || value
  }
  if (value === undefined || value === null || value === "") return "—"
  if (type === "currency") return `INR ${formatNumberIN(value)}`
  if (type === "number") return formatNumberIN(value)
  if (type === "date") return displayDate(value)
  return String(value)
}

export function createTablePdf({ table, columns, rows, hiddenColumns, filters, search, template, date }) {
  const visibleColumns = columns.filter((column) => !hiddenColumns.includes(column.name))
  const reportColumns = visibleColumns.length ? visibleColumns : columns
  const orientation = reportColumns.length > 4 ? "landscape" : "portrait"
  const doc = new jsPDF({ orientation, unit: "mm", format: "a4" })
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const margin = 12

  doc.setFillColor(30, 41, 59)
  doc.rect(0, 0, pageWidth, 29, "F")
  doc.setTextColor(148, 163, 184)
  doc.setFont("helvetica", "bold")
  doc.setFontSize(8)
  doc.text("BDM TRACKER", margin, 9)
  doc.setTextColor(255, 255, 255)
  doc.setFontSize(16)
  doc.text(`${table.domain} | ${table.table}`, margin, 20)

  const generatedAt = new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date())
  doc.setTextColor(71, 85, 105)
  doc.setFont("helvetica", "normal")
  doc.setFontSize(8)
  doc.text(`${rows.length} records | Generated ${generatedAt}`, margin, 36)

  const filterText = `Filters: ${getFilterSummary(filters, search, columns, template)}`
  const wrappedFilters = doc.splitTextToSize(filterText, pageWidth - margin * 2)
  doc.text(wrappedFilters, margin, 42)
  const tableStartY = 44 + wrappedFilters.length * 4

  autoTable(doc, {
    startY: tableStartY,
    margin: { left: margin, right: margin, top: margin, bottom: 14 },
    head: [reportColumns.map((column) => column.name)],
    body: rows.map((row) => reportColumns.map((column) => getCellValue(row, column, template, columns))),
    theme: "grid",
    styles: {
      font: "helvetica",
      fontSize: 8,
      cellPadding: 2.2,
      overflow: "linebreak",
      valign: "top",
      textColor: [41, 50, 65],
      lineColor: [226, 232, 240],
      lineWidth: 0.15,
    },
    headStyles: {
      fillColor: [51, 65, 85],
      textColor: [255, 255, 255],
      fontStyle: "bold",
    },
    alternateRowStyles: { fillColor: [245, 247, 250] },
    didDrawPage: ({ pageNumber }) => {
      doc.setFontSize(8)
      doc.setTextColor(100, 116, 139)
      doc.text(`Page ${pageNumber}`, pageWidth - margin, pageHeight - 6, { align: "right" })
    },
  })

  const filename = `${table.domain}-${table.table}-${date}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
  return { doc, filename: `${filename || "bdm-report"}.pdf` }
}

export function createPaymentReceiptPdf({ table, row, date }) {
  const doc = new jsPDF({ unit: "mm", format: "a4" })
  const pageWidth = doc.internal.pageSize.getWidth()
  const margin = 20
  const projectName = String(row["Project Name"] || "Project")
  const projectLines = doc.splitTextToSize(projectName, pageWidth - margin * 2 - 16)
  const projectBoxHeight = Math.max(40, 20 + projectLines.length * 7)

  doc.setFillColor(30, 41, 59)
  doc.rect(0, 0, pageWidth, 38, "F")
  doc.setTextColor(148, 163, 184)
  doc.setFont("helvetica", "bold")
  doc.setFontSize(9)
  doc.text("BDM TRACKER", margin, 13)
  doc.setTextColor(255, 255, 255)
  doc.setFontSize(20)
  doc.text("PAYMENT RECEIPT", margin, 28)

  doc.setTextColor(71, 85, 105)
  doc.setFont("helvetica", "normal")
  doc.setFontSize(10)
  doc.text(`${table.domain} | ${table.table}`, margin, 50)

  doc.setDrawColor(226, 232, 240)
  doc.setFillColor(248, 250, 252)
  doc.roundedRect(margin, 60, pageWidth - margin * 2, projectBoxHeight, 4, 4, "FD")
  doc.setTextColor(100, 116, 139)
  doc.setFontSize(9)
  doc.text("RECEIVED FROM / PROJECT", margin + 8, 72)
  doc.setTextColor(30, 41, 59)
  doc.setFont("helvetica", "bold")
  doc.setFontSize(15)
  doc.text(projectLines, margin + 8, 82)

  const details = [
    ["Payment amount", `INR ${formatNumberIN(row.Amount)}`],
    ["Payment date", displayDate(row["Payment Date"])],
    ["Payment method", String(row["Payment Method"] || "—")],
    ["Reference", String(row.Reference || "—")],
    ["Receipt ID", String(row.ID || "—")],
    ["Notes", String(row.Notes || "—")],
  ]
  autoTable(doc, {
    startY: 68 + projectBoxHeight,
    margin: { left: margin, right: margin },
    body: details,
    theme: "plain",
    styles: {
      font: "helvetica",
      fontSize: 11,
      cellPadding: 5,
      overflow: "linebreak",
      textColor: [41, 50, 65],
    },
    columnStyles: {
      0: { fontStyle: "bold", textColor: [100, 116, 139], cellWidth: 55 },
    },
    didParseCell: (data) => {
      if (data.row.index === 0 && data.column.index === 1) {
        data.cell.styles.fontSize = 15
        data.cell.styles.fontStyle = "bold"
        data.cell.styles.textColor = [15, 118, 110]
      }
    },
  })

  doc.setFontSize(8)
  doc.setTextColor(148, 163, 184)
  doc.text(`Generated ${displayDate(date)}`, margin, 280)

  const filename = `${table.table}-${projectName}-receipt-${row.ID || date}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
  return { doc, filename: `${filename || "payment-receipt"}.pdf` }
}

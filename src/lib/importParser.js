import { computeDurationText, isValidBusinessDate, normalizeDateValue } from "./dates.js"
import { applyComputedFields } from "./templates.js"

function normalizeKey(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "")
}

export function parseDelimitedText(text, delimiter = "\t") {
  const input = String(text || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n")
  if (!input.trim()) return []

  const rows = []
  let row = []
  let cell = ""
  let inQuotes = false

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i]
    const next = input[i + 1]

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"'
        i += 1
      } else if (ch === '"') {
        inQuotes = false
      } else {
        cell += ch
      }
      continue
    }

    if (ch === '"' && cell === "") {
      inQuotes = true
      continue
    }

    if (ch === delimiter) {
      row.push(cell.trim())
      cell = ""
      continue
    }

    if (ch === "\n") {
      row.push(cell.trim())
      if (row.some((v) => v !== "")) {
        rows.push(row)
      }
      row = []
      cell = ""
      continue
    }

    cell += ch
  }

  row.push(cell.trim())
  if (row.some((v) => v !== "")) {
    rows.push(row)
  }

  return rows
}

export function parseImportInput(rawText, { format = "auto", hasHeader = true } = {}) {
  const text = String(rawText || "")
  const trimmed = text.trim()
  if (!trimmed) {
    return { format: "empty", headers: [], rows: [], error: "" }
  }

  let resolvedFormat = format
  if (resolvedFormat === "auto") {
    if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
      resolvedFormat = "json"
    } else if (trimmed.includes("\t")) {
      resolvedFormat = "tsv"
    } else if (trimmed.includes(",")) {
      resolvedFormat = "csv"
    } else {
      resolvedFormat = "tsv"
    }
  }

  if (resolvedFormat === "json") {
    try {
      let parsed
      try {
        parsed = JSON.parse(trimmed)
      } catch {
        // Retry after stripping trailing commas before } or ]
        const relaxed = trimmed.replace(/,\s*([}\]])/g, "$1")
        parsed = JSON.parse(relaxed)
      }

      let list = null
      if (Array.isArray(parsed)) {
        list = parsed
      } else if (parsed && typeof parsed === "object") {
        if (Array.isArray(parsed.rows)) list = parsed.rows
        else if (Array.isArray(parsed.data)) list = parsed.data
        else {
          const nestedArray = Object.values(parsed).find(
            (val) => Array.isArray(val) && val.length > 0 && val[0] && typeof val[0] === "object",
          )
          list = nestedArray || [parsed]
        }
      }

      if (!list || list.length === 0) {
        return { format: "json", headers: [], rows: [], error: "JSON array is empty." }
      }

      // Support array of arrays: [["Name", "Phone"], ["Ari", "98765"]]
      if (Array.isArray(list[0])) {
        const matrix = list
          .filter((r) => Array.isArray(r))
          .map((r) => r.map((cell) => (cell === null || cell === undefined ? "" : String(cell))))
        const maxCols = matrix.reduce((max, r) => Math.max(max, r.length), 0)
        const padded = matrix.map((r) => {
          const copy = [...r]
          while (copy.length < maxCols) copy.push("")
          return copy
        })
        if (hasHeader && padded.length > 1) {
          return {
            format: "json",
            headers: padded[0].map((h, idx) => h || `Column ${idx + 1}`),
            rows: padded.slice(1),
            error: "",
          }
        }
        return {
          format: "json",
          headers: Array.from({ length: maxCols }, (_, idx) => `Column ${idx + 1}`),
          rows: padded,
          error: "",
        }
      }

      const objectRows = list.filter((item) => item && typeof item === "object" && !Array.isArray(item))
      if (objectRows.length === 0) {
        return {
          format: "json",
          headers: [],
          rows: [],
          error: "JSON must be an object, an array of objects, or an array of row arrays.",
        }
      }

      const headerSet = new Set()
      objectRows.forEach((obj) => {
        Object.keys(obj).forEach((key) => {
          const clean = String(key).trim()
          if (clean) headerSet.add(clean)
        })
      })

      const headers = [...headerSet]
      const rows = objectRows.map((obj) =>
        headers.map((header) => {
          const val = obj[header]
          if (val === null || val === undefined) return ""
          if (typeof val === "object") return JSON.stringify(val)
          return String(val)
        }),
      )

      return { format: "json", headers, rows, error: "" }
    } catch (err) {
      return {
        format: "json",
        headers: [],
        rows: [],
        error: `Invalid JSON: ${err instanceof Error ? err.message : "parse error"}`,
      }
    }
  }

  const delimiter = resolvedFormat === "csv" ? "," : "\t"
  const matrix = parseDelimitedText(text, delimiter)
  if (matrix.length === 0) {
    return { format: resolvedFormat, headers: [], rows: [], error: "No rows found." }
  }

  const maxCols = matrix.reduce((max, r) => Math.max(max, r.length), 0)
  const padded = matrix.map((r) => {
    const copy = [...r]
    while (copy.length < maxCols) copy.push("")
    return copy
  })

  if (hasHeader) {
    const headers = padded[0].map((h, idx) => h || `Column ${idx + 1}`)
    const rows = padded.slice(1)
    if (rows.length === 0) {
      return {
        format: resolvedFormat,
        headers,
        rows: [],
        error: "Header row found, but no data rows below it. Uncheck 'First row is header' to import it as data.",
      }
    }
    return { format: resolvedFormat, headers, rows, error: "" }
  }

  const headers = Array.from({ length: maxCols }, (_, idx) => `Column ${idx + 1}`)
  return { format: resolvedFormat, headers, rows: padded, error: "" }
}

export function getEditableTableColumns(tableColumns = []) {
  return tableColumns.filter(
    (col) =>
      col.system !== "createdDate" &&
      col.computed !== true &&
      String(col.name || "").toLowerCase() !== "id",
  )
}

export function suggestColumnMappings(sourceHeaders = [], tableColumns = [], hasHeader = true) {
  const editable = getEditableTableColumns(tableColumns)
  if (!hasHeader) {
    return sourceHeaders.map((_, idx) => editable[idx]?.name || "")
  }

  const used = new Set()
  return sourceHeaders.map((header) => {
    const trimmed = String(header || "").trim()
    if (!trimmed) return ""

    const exact = editable.find(
      (col) => col.name.toLowerCase() === trimmed.toLowerCase() && !used.has(col.name),
    )
    if (exact) {
      used.add(exact.name)
      return exact.name
    }

    const norm = normalizeKey(trimmed)
    const fuzzy = editable.find(
      (col) => normalizeKey(col.name) === norm && !used.has(col.name),
    )
    if (fuzzy) {
      used.add(fuzzy.name)
      return fuzzy.name
    }

    return ""
  })
}

export function coerceCellValue(rawValue, column) {
  const str = String(rawValue ?? "").trim()
  if (str === "") return { value: "", warning: "" }

  if (column.type === "number" || column.type === "currency") {
    const cleaned = str.replace(/[₹$€£,\s]/g, "")
    const num = Number(cleaned)
    if (!Number.isFinite(num)) {
      return { value: str, warning: `"${str}" is not a valid number for ${column.name}` }
    }
    return { value: num, warning: "" }
  }

  if (column.type === "date") {
    const normalized = normalizeDateValue(str)
    if (!normalized || !isValidBusinessDate(normalized)) {
      return { value: str, warning: `"${str}" is not a valid date for ${column.name}` }
    }
    return { value: normalized, warning: "" }
  }

  if (column.type === "dropdown") {
    const options = Array.isArray(column.options) ? column.options : []
    const matched = options.find((opt) => String(opt).toLowerCase() === str.toLowerCase())
    if (matched) return { value: matched, warning: "" }
    if (options.length > 0) {
      return { value: str, warning: `"${str}" is not in ${column.name} options` }
    }
  }

  return { value: str, warning: "" }
}

export function buildImportRows({ headers, rawRows, mappings, tableColumns, template }) {
  const colByName = new Map(tableColumns.map((c) => [c.name, c]))
  const warnings = []
  const preparedRows = []

  rawRows.forEach((rawRow, rowIdx) => {
    const record = {}
    let hasAnyValue = false

    headers.forEach((_, colIdx) => {
      const targetName = mappings[colIdx]
      if (!targetName) return
      const targetCol = colByName.get(targetName)
      if (!targetCol) return

      const rawVal = rawRow[colIdx]
      const { value, warning } = coerceCellValue(rawVal, targetCol)
      if (value !== "") hasAnyValue = true
      if (warning) {
        warnings.push(`Row ${rowIdx + 1}: ${warning}`)
      }
      record[targetName] = value
    })

    if (!hasAnyValue) return

    tableColumns.forEach((col) => {
      if (col.system === "createdDate" || String(col.name).toLowerCase() === "id") return
      if (record[col.name] === undefined) {
        record[col.name] = ""
      }
    })

    const computed = applyComputedFields(record, tableColumns)
    if (template === "projects" && colByName.has("Duration of Work")) {
      computed["Duration of Work"] = computeDurationText(computed["Start Date"], computed["End Date"])
    }

    preparedRows.push(computed)
  })

  return { rows: preparedRows, warnings }
}

export function parseSingleColumnValues(rawText) {
  const lines = String(rawText || "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n")

  while (lines.length > 0 && lines[lines.length - 1].trim() === "") {
    lines.pop()
  }
  while (lines.length > 0 && lines[0].trim() === "") {
    lines.shift()
  }

  return lines.map((line) => line.trim())
}

export function buildSampleImportData(tableColumns = [], kind = "json") {
  const editable = getEditableTableColumns(tableColumns)
  const sampleValue = (col, rowIdx) => {
    if (col.type === "dropdown") {
      const opts = Array.isArray(col.options) ? col.options : []
      return opts[rowIdx % opts.length] || `Option ${rowIdx + 1}`
    }
    if (col.type === "number" || col.type === "currency") {
      if (col.name.toLowerCase().includes("received")) return rowIdx === 0 ? 50000 : 120000
      return rowIdx === 0 ? 150000 : 120000
    }
    if (col.type === "date") {
      return rowIdx === 0 ? "2026-12-20" : "2026-12-28"
    }
    if (col.type === "phone") {
      return rowIdx === 0 ? "+91 98765 43210" : "+91 98123 45678"
    }
    return rowIdx === 0 ? `Sample ${col.name} 1` : `Sample ${col.name} 2`
  }

  const rows = [0, 1].map((rowIdx) => {
    const obj = {}
    editable.forEach((col) => {
      obj[col.name] = sampleValue(col, rowIdx)
    })
    return obj
  })

  if (kind === "json") {
    return JSON.stringify(rows, null, 2)
  }

  const sep = kind === "csv" ? "," : "\t"
  const escapeCell = (val) => {
    const s = String(val ?? "")
    if (kind === "csv" && (s.includes(",") || s.includes('"') || s.includes("\n"))) {
      return `"${s.replace(/"/g, '""')}"`
    }
    return s
  }
  const headerLine = editable.map((c) => escapeCell(c.name)).join(sep)
  const dataLines = rows.map((r) => editable.map((c) => escapeCell(r[c.name])).join(sep))
  return [headerLine, ...dataLines].join("\n")
}

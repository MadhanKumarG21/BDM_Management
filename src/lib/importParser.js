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
      try {
        JSON.parse(trimmed)
        resolvedFormat = "json"
      } catch {
        resolvedFormat = trimmed.includes("\t") ? "tsv" : "csv"
      }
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
      const parsed = JSON.parse(trimmed)
      let list = null
      if (Array.isArray(parsed)) {
        list = parsed
      } else if (parsed && typeof parsed === "object") {
        if (Array.isArray(parsed.rows)) list = parsed.rows
        else if (Array.isArray(parsed.data)) list = parsed.data
        else list = [parsed]
      }

      if (!list || list.length === 0) {
        return { format: "json", headers: [], rows: [], error: "JSON array is empty." }
      }

      const objectRows = list.filter((item) => item && typeof item === "object" && !Array.isArray(item))
      if (objectRows.length === 0) {
        return {
          format: "json",
          headers: [],
          rows: [],
          error: "JSON must be an object or an array of objects.",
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

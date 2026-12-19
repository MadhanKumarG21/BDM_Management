import { useEffect, useMemo, useState } from "react"
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardPaste,
  Columns3,
  FileJson,
  FileSpreadsheet,
  Loader2,
  Upload,
  X,
} from "lucide-react"
import {
  buildImportRows,
  buildSampleImportData,
  coerceCellValue,
  getEditableTableColumns,
  parseImportInput,
  parseSingleColumnValues,
  suggestColumnMappings,
} from "../lib/importParser"
import { applyComputedFields } from "../lib/templates"

export function ImportDataModal({
  tableName,
  template = "blank",
  accent = "indigo",
  columns = [],
  existingRows = [],
  selectedIds = [],
  initialText = "",
  onClose,
  onImportRows,
  onUpdateColumnRows,
}) {
  const editableColumns = useMemo(() => getEditableTableColumns(columns), [columns])

  const [mode, setMode] = useState("rows") // "rows" | "column"
  const [rawText, setRawText] = useState(initialText)
  const [format, setFormat] = useState("auto")
  const [hasHeader, setHasHeader] = useState(true)
  const [mappings, setMappings] = useState([])

  // Single-column mode state
  const [targetColName, setTargetColName] = useState(() => editableColumns[0]?.name || "")
  const [colText, setColText] = useState("")
  const [colAction, setColAction] = useState("add") // "add" | "update"

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")

  const parsed = useMemo(
    () => parseImportInput(rawText, { format, hasHeader }),
    [rawText, format, hasHeader],
  )

  useEffect(() => {
    if (parsed.headers.length > 0) {
      setMappings(suggestColumnMappings(parsed.headers, columns, hasHeader))
    } else {
      setMappings([])
    }
  }, [parsed.headers, columns, hasHeader])

  const built = useMemo(() => {
    if (mode !== "rows" || parsed.error || parsed.rows.length === 0) {
      return { rows: [], warnings: [] }
    }
    return buildImportRows({
      headers: parsed.headers,
      rawRows: parsed.rows,
      mappings,
      tableColumns: columns,
      template,
    })
  }, [mode, parsed, mappings, columns, template])

  const singleColValues = useMemo(() => parseSingleColumnValues(colText), [colText])
  const targetCol = useMemo(
    () => editableColumns.find((c) => c.name === targetColName) || editableColumns[0] || null,
    [editableColumns, targetColName],
  )

  const targetExistingRows = useMemo(() => {
    if (selectedIds.length > 0) {
      const idSet = new Set(selectedIds.map(String))
      return existingRows.filter((r) => idSet.has(String(r.ID)))
    }
    return existingRows
  }, [existingRows, selectedIds])

  const singleColPreview = useMemo(() => {
    if (!targetCol || singleColValues.length === 0) {
      return { items: [], warnings: [] }
    }
    const warnings = []
    const items = singleColValues.map((raw, idx) => {
      const { value, warning } = coerceCellValue(raw, targetCol)
      if (warning) warnings.push(`Line ${idx + 1}: ${warning}`)
      const targetRow = colAction === "update" ? targetExistingRows[idx] || null : null
      return { raw, value, targetRow }
    })
    return { items, warnings }
  }, [targetCol, singleColValues, colAction, targetExistingRows])

  function handleFileChange(e) {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const content = String(reader.result || "")
      setRawText(content)
      if (file.name.toLowerCase().endsWith(".json")) setFormat("json")
      else if (file.name.toLowerCase().endsWith(".csv")) setFormat("csv")
      else if (file.name.toLowerCase().endsWith(".tsv")) setFormat("tsv")
      else setFormat("auto")
      setError("")
    }
    reader.onerror = () => setError("Could not read the selected file.")
    reader.readAsText(file)
    e.target.value = ""
  }

  function updateMapping(colIdx, nextTarget) {
    setMappings((prev) =>
      prev.map((val, idx) => {
        if (idx === colIdx) return nextTarget
        if (nextTarget && val === nextTarget) return ""
        return val
      }),
    )
    if (error) setError("")
  }

  async function handleSubmit() {
    setError("")
    if (mode === "rows") {
      if (parsed.error) {
        setError(parsed.error)
        return
      }
      if (built.rows.length === 0) {
        setError("No valid rows to import. Paste data and map at least one column.")
        return
      }
      setSaving(true)
      try {
        await onImportRows(built.rows)
        onClose()
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not import rows")
      } finally {
        setSaving(false)
      }
      return
    }

    // Single column mode
    if (!targetCol) {
      setError("Select a target column.")
      return
    }
    if (singleColPreview.items.length === 0) {
      setError("Paste at least one value.")
      return
    }

    setSaving(true)
    try {
      if (colAction === "add") {
        const newRows = singleColPreview.items.map(({ value }) => {
          const base = {}
          editableColumns.forEach((col) => {
            base[col.name] = col.name === targetCol.name ? value : ""
          })
          return applyComputedFields(base, columns)
        })
        await onImportRows(newRows)
      } else {
        const updates = singleColPreview.items
          .filter((item) => item.targetRow)
          .map((item) => ({
            id: String(item.targetRow.ID),
            data: applyComputedFields(
              { ...item.targetRow, [targetCol.name]: item.value },
              columns,
            ),
          }))
        if (updates.length === 0) {
          setError("No existing rows available to update.")
          setSaving(false)
          return
        }
        await onUpdateColumnRows(updates)
      }
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not apply column data")
    } finally {
      setSaving(false)
    }
  }

  const mappedCount = mappings.filter(Boolean).length
  const activeWarnings = mode === "rows" ? built.warnings : singleColPreview.warnings
  const previewCount =
    mode === "rows"
      ? built.rows.length
      : colAction === "add"
        ? singleColPreview.items.length
        : singleColPreview.items.filter((i) => i.targetRow).length

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="glass-modal wide-modal" onClick={(e) => e.stopPropagation()}>
        <div className={`modal-grad-header accent-${accent}`}>
          <div>
            <div className="drawer-eyebrow">Import / Paste Data</div>
            <h3>Import into {tableName}</h3>
          </div>
          <button type="button" className="icon-close light" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body import-modal-body">
          {/* Mode Switcher */}
          <div className="import-mode-switcher">
            <div className="import-mode-options">
              <button
                type="button"
                onClick={() => { setMode("rows"); setError("") }}
                className={mode === "rows" ? "grad-btn import-mode-btn" : "glass-btn import-mode-btn"}
              >
                <FileSpreadsheet size={15} /> Paste Rows / JSON / CSV
              </button>
              <button
                type="button"
                className={mode === "column" ? "grad-btn import-mode-btn" : "glass-btn import-mode-btn"}
                onClick={() => { setMode("column"); setError("") }}
              >
                <Columns3 size={15} /> Paste Single Column
              </button>
            </div>

            {mode === "rows" && (
              <div className="import-mode-options">
                <button
                  type="button"
                  className="glass-btn import-upload-btn"
                  onClick={() => {
                    setFormat("json")
                    setRawText(buildSampleImportData(columns, "json"))
                    setError("")
                  }}
                >
                  <FileJson size={14} /> Sample JSON
                </button>
                <label className="glass-btn import-upload-btn">
                  <Upload size={14} /> Upload CSV / JSON
                  <input
                    type="file"
                    accept=".csv,.tsv,.txt,.json"
                    onChange={handleFileChange}
                    style={{ display: "none" }}
                  />
                </label>
              </div>
            )}
          </div>

          {mode === "rows" ? (
            <>
              <div className="import-format-row">
                <label className="import-format-field">
                  Format:
                  <select
                    className="select-input"
                    value={format}
                    onChange={(e) => setFormat(e.target.value)}
                  >
                    <option value="auto">Auto-detect</option>
                    <option value="tsv">Excel / Sheets (Tab)</option>
                    <option value="csv">CSV (Comma)</option>
                    <option value="json">JSON</option>
                  </select>
                </label>

                {parsed.format !== "json" && (
                  <label style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "13px", cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={hasHeader}
                      onChange={(e) => setHasHeader(e.target.checked)}
                    />
                    First row is header
                  </label>
                )}

                {parsed.format !== "empty" && !parsed.error && (
                  <span className="badge import-format-badge">
                    {parsed.format.toUpperCase()} • {parsed.rows.length} {parsed.rows.length === 1 ? "row" : "rows"}
                  </span>
                )}
              </div>

              <textarea
                className="text-input"
                rows={6}
                value={rawText}
                onChange={(e) => { setRawText(e.target.value); setError("") }}
                placeholder={`Paste directly from Excel / Google Sheets, CSV, or JSON:\n\nExample JSON:\n[{"${editableColumns[0]?.name || "Name"}": "Acme Corp"}]`}
                style={{ fontFamily: "monospace", fontSize: "12.5px", resize: "vertical" }}
              />

              {parsed.error && (
                <div className="form-error">{parsed.error}</div>
              )}

              {!parsed.error && parsed.headers.length > 0 && (
                <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                  <div style={{ fontSize: "12.5px", fontWeight: 600, color: "var(--slate-muted)" }}>
                    Column Mapping ({mappedCount} of {parsed.headers.length} mapped)
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))", gap: "8px" }}>
                    {parsed.headers.map((header, idx) => (
                      <div
                        key={`${header}-${idx}`}
                        style={{
                          padding: "8px 10px",
                          borderRadius: "10px",
                          border: "1px solid var(--border-subtle, rgba(148,163,184,0.25))",
                          background: "rgba(255,255,255,0.5)",
                          display: "flex",
                          flexDirection: "column",
                          gap: "4px",
                        }}
                      >
                        <div style={{ fontSize: "12px", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={header}>
                          {header}
                        </div>
                        <select
                          className="select-input"
                          value={mappings[idx] || ""}
                          onChange={(e) => updateMapping(idx, e.target.value)}
                          style={{ padding: "4px 8px", fontSize: "12.5px" }}
                        >
                          <option value="">(Skip column)</option>
                          {editableColumns.map((col) => (
                            <option key={col.name} value={col.name}>
                              {col.name} ({col.type})
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {!parsed.error && parsed.headers.length > 0 && mappedCount === 0 && (
                <div className="form-error">
                  No columns are mapped yet. Select matching table columns in Column Mapping above.
                </div>
              )}

              {built.rows.length > 0 && (
                <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                  <div style={{ fontSize: "12.5px", fontWeight: 600, color: "var(--slate-muted)" }}>
                    Preview (showing {Math.min(5, built.rows.length)} of {built.rows.length} rows)
                  </div>
                  <div style={{ overflowX: "auto", border: "1px solid rgba(148,163,184,0.25)", borderRadius: "10px" }}>
                    <table className="data-table" style={{ fontSize: "12px" }}>
                      <thead>
                        <tr>
                          {editableColumns.map((col) => (
                            <th key={col.name}>{col.name}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {built.rows.slice(0, 5).map((row, idx) => (
                          <tr key={idx}>
                            {editableColumns.map((col) => (
                              <td key={col.name}>{String(row[col.name] ?? "")}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "12px" }}>
                <label style={{ display: "flex", flexDirection: "column", gap: "5px", fontSize: "13px", fontWeight: 500 }}>
                  Target Column
                  <select
                    className="select-input"
                    value={targetCol?.name || ""}
                    onChange={(e) => setTargetColName(e.target.value)}
                  >
                    {editableColumns.map((col) => (
                      <option key={col.name} value={col.name}>
                        {col.name} ({col.type})
                      </option>
                    ))}
                  </select>
                </label>

                <label style={{ display: "flex", flexDirection: "column", gap: "5px", fontSize: "13px", fontWeight: 500 }}>
                  How to apply
                  <select
                    className="select-input"
                    value={colAction}
                    onChange={(e) => setColAction(e.target.value)}
                  >
                    <option value="add">Add as new rows</option>
                    <option value="update" disabled={existingRows.length === 0}>
                      {selectedIds.length > 0
                        ? `Fill ${selectedIds.length} selected rows`
                        : `Fill existing rows (${existingRows.length} available)`}
                    </option>
                  </select>
                </label>
              </div>

              <textarea
                className="text-input"
                rows={6}
                value={colText}
                onChange={(e) => { setColText(e.target.value); setError("") }}
                placeholder={`Paste a column copied from Excel or Google Sheets (one value per line) for "${targetCol?.name || "Column"}"...`}
                style={{ fontFamily: "monospace", fontSize: "12.5px", resize: "vertical" }}
              />

              {singleColPreview.items.length > 0 && (
                <div style={{ fontSize: "12.5px", color: "var(--slate-muted)" }}>
                  <CheckCircle2 size={14} style={{ verticalAlign: "text-bottom", marginRight: "4px" }} />
                  Ready to {colAction === "add" ? "create" : "update"} {previewCount}{" "}
                  {previewCount === 1 ? "row" : "rows"} in <strong>{targetCol?.name}</strong>.
                  {colAction === "update" && singleColPreview.items.length > targetExistingRows.length && (
                    <span> ({singleColPreview.items.length - targetExistingRows.length} extra lines ignored)</span>
                  )}
                </div>
              )}
            </>
          )}

          {activeWarnings.length > 0 && (
            <div
              style={{
                padding: "8px 12px",
                borderRadius: "10px",
                background: "rgba(245, 158, 11, 0.12)",
                border: "1px solid rgba(245, 158, 11, 0.35)",
                fontSize: "12px",
                display: "flex",
                flexDirection: "column",
                gap: "3px",
              }}
            >
              <div style={{ fontWeight: 600, display: "flex", alignItems: "center", gap: "6px" }}>
                <AlertTriangle size={14} /> {activeWarnings.length} formatting {activeWarnings.length === 1 ? "note" : "notes"}
              </div>
              {activeWarnings.slice(0, 4).map((w, i) => (
                <div key={i}>{w}</div>
              ))}
              {activeWarnings.length > 4 && <div>...and {activeWarnings.length - 4} more</div>}
            </div>
          )}

          {error && <div className="form-error">{error}</div>}
        </div>

        <div className="modal-footer">
          <button type="button" className="glass-btn" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button
            type="button"
            className="grad-btn"
            onClick={handleSubmit}
            disabled={saving || previewCount === 0}
          >
            {saving ? (
              <>
                <Loader2 size={15} className="spin" /> Importing...
              </>
            ) : (
              <>
                <ClipboardPaste size={15} /> Import {previewCount > 0 ? `${previewCount} ${previewCount === 1 ? "Row" : "Rows"}` : "Data"}
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}

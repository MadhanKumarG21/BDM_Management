import { useState } from "react"
import { Loader2, Lock, Plus, Trash2, X } from "lucide-react"
import { COLUMN_TYPES, validateName } from "../lib/templates"
import { CustomSelect } from "./CustomSelect"

export function TableSettingsDrawer({
  tableMeta,
  onClose,
  onAddColumn,
  onDeleteColumn,
}) {
  const [colName, setColName] = useState("")
  const [colType, setColType] = useState("text")
  const [optionsText, setOptionsText] = useState("")
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)
  const [confirmDeleteCol, setConfirmDeleteCol] = useState(null)

  const columns = tableMeta?.columns || []

  async function handleAdd(e) {
    e.preventDefault()
    const err = validateName(
      colName,
      "Column name",
      columns.map((c) => c.name),
      80,
    )
    if (err) {
      setError(err)
      return
    }
    const options =
      colType === "dropdown"
        ? optionsText
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
        : []
    if (colType === "dropdown" && options.length === 0) {
      setError("Enter at least one comma-separated option for Dropdown.")
      return
    }

    setSaving(true)
    setError("")
    try {
      await onAddColumn({
        name: colName.trim(),
        type: colType,
        options,
      })
      setColName("")
      setColType("text")
      setOptionsText("")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add column")
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(columnName) {
    setSaving(true)
    setError("")
    try {
      await onDeleteColumn(columnName)
      setConfirmDeleteCol(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete column")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="drawer-backdrop"
      role="presentation"
      onClick={(e) => e.target === e.currentTarget && !saving && onClose()}
    >
      <aside className="glass-drawer right" role="dialog" aria-modal="true" aria-labelledby="drawer-title">
        <div className="drawer-grad-header accent-indigo">
          <div>
            <span className="drawer-kicker">TABLE SETTINGS</span>
            <h2 id="drawer-title">{tableMeta.table}</h2>
          </div>
          <button type="button" className="drawer-close-btn" onClick={onClose} disabled={saving} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="drawer-body">
          <div className="builder-section" style={{ marginTop: 0 }}>
            <span className="builder-label">Columns in Google Sheet</span>
            <div className="drawer-col-list">
              <div className="drawer-col-item locked">
                <div>
                  <strong>ID</strong>
                  <small>Built-in • Auto UUID</small>
                </div>
                <span className="locked-pill">
                  <Lock size={12} aria-hidden="true" /> Required
                </span>
              </div>
              {columns.map((col) => {
                const typeLabel = COLUMN_TYPES.find((t) => t.value === col.type)?.label || col.type
                const isConfirming = confirmDeleteCol === col.name
                return (
                  <div className="drawer-col-item" key={col.name}>
                    <div>
                      <strong>{col.name}</strong>
                      <small>
                        {typeLabel}
                        {col.type === "dropdown" && col.options?.length ? ` (${col.options.join(", ")})` : ""}
                      </small>
                    </div>
                    {isConfirming ? (
                      <div className="inline-confirm">
                        <button
                          type="button"
                          className="grad-btn danger compact-btn"
                          disabled={saving}
                          onClick={() => handleDelete(col.name)}
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          className="glass-btn compact-btn"
                          disabled={saving}
                          onClick={() => setConfirmDeleteCol(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="icon-mini danger"
                        disabled={saving || columns.length <= 1}
                        title={columns.length <= 1 ? "At least one column is required" : `Delete ${col.name}`}
                        aria-label={`Delete column ${col.name}`}
                        onClick={() => setConfirmDeleteCol(col.name)}
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          </div>

          <form className="drawer-add-form" onSubmit={handleAdd}>
            <span className="builder-label">Add New Column</span>
            <label className="field-block full">
              <span>Column Name</span>
              <input
                placeholder="e.g. Priority, Invoice #, City"
                value={colName}
                onChange={(e) => {
                  setColName(e.target.value)
                  if (error) setError("")
                }}
                disabled={saving}
              />
            </label>
            <div className="field-block full">
              <span>Type</span>
              <CustomSelect
                value={colType}
                options={COLUMN_TYPES}
                onChange={setColType}
                disabled={saving}
                ariaLabel="Column type"
              />
            </div>
            {colType === "dropdown" && (
              <label className="field-block full">
                <span>Options (comma-separated)</span>
                <input
                  placeholder="e.g. High, Medium, Low"
                  value={optionsText}
                  onChange={(e) => setOptionsText(e.target.value)}
                  disabled={saving}
                />
              </label>
            )}

            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}

            <button type="submit" className="grad-btn" style={{ width: "100%", justifyContent: "center" }} disabled={saving}>
              {saving ? (
                <>
                  <Loader2 className="spin" size={16} aria-hidden="true" /> Saving…
                </>
              ) : (
                <>
                  <Plus size={16} aria-hidden="true" /> Add Column
                </>
              )}
            </button>
          </form>
        </div>
      </aside>
    </div>
  )
}

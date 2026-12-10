import { useState } from "react"
import { AlertTriangle, Loader2, X } from "lucide-react"

export function ConfirmModal({
  title,
  message,
  confirmText = "Delete",
  requireTypedName = "",
  onClose,
  onConfirm,
}) {
  const [typed, setTyped] = useState("")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")

  const canConfirm = !requireTypedName || typed.trim() === requireTypedName

  async function handleConfirm(e) {
    e.preventDefault()
    if (!canConfirm || saving) return
    setSaving(true)
    setError("")
    try {
      await onConfirm()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed")
      setSaving(false)
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(e) => e.target === e.currentTarget && !saving && onClose()}
    >
      <div className="glass-modal compact-modal" role="dialog" aria-modal="true" aria-labelledby="confirm-title">
        <div className="modal-grad-header accent-red">
          <div className="confirm-title-row">
            <span className="danger-grad-icon" aria-hidden="true">
              <AlertTriangle size={20} />
            </span>
            <div>
              <span className="drawer-kicker">CONFIRM DELETE</span>
              <h2 id="confirm-title">{title}</h2>
            </div>
          </div>
          <button type="button" className="drawer-close-btn" onClick={onClose} disabled={saving} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <form className="modal-form-body" onSubmit={handleConfirm}>
          <p className="confirm-message">{message}</p>

          {requireTypedName && (
            <label className="field-block full" style={{ marginTop: 14 }}>
              <span>
                Type <strong>{requireTypedName}</strong> to confirm
              </span>
              <input
                autoFocus
                placeholder={requireTypedName}
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                disabled={saving}
              />
            </label>
          )}

          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}

          <div className="modal-actions">
            <button type="button" className="glass-btn" onClick={onClose} disabled={saving}>
              Cancel
            </button>
            <button type="submit" className="grad-btn danger" disabled={!canConfirm || saving}>
              {saving ? (
                <>
                  <Loader2 className="spin" size={16} aria-hidden="true" /> Deleting…
                </>
              ) : (
                confirmText
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

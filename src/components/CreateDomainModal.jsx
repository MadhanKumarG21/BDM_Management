import { useState } from "react"
import { Loader2, X } from "lucide-react"
import { validateName } from "../lib/templates"

export function CreateDomainModal({ existingDomains, onClose, onCreate }) {
  const [name, setName] = useState("")
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    const err = validateName(name, "Domain name", existingDomains, 30)
    if (err) {
      setError(err)
      return
    }
    setSaving(true)
    setError("")
    try {
      await onCreate(name.trim())
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not create domain")
      setSaving(false)
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(e) => e.target === e.currentTarget && !saving && onClose()}
    >
      <div className="glass-modal compact-modal" role="dialog" aria-modal="true" aria-labelledby="create-domain-title">
        <div className="modal-grad-header accent-indigo">
          <div>
            <span className="drawer-kicker">NEW DOMAIN</span>
            <h2 id="create-domain-title">Create Domain</h2>
          </div>
          <button type="button" className="drawer-close-btn" onClick={onClose} disabled={saving} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <form className="modal-form-body" onSubmit={handleSubmit}>
          <label className="field-block full">
            <span>
              Domain Name <em>*</em>
            </span>
            <input
              autoFocus
              maxLength={30}
              placeholder="e.g. Web Development, Consulting"
              value={name}
              onChange={(e) => {
                setName(e.target.value)
                if (error) setError("")
              }}
              disabled={saving}
            />
            <small className="field-hint">{name.trim().length}/30 characters</small>
          </label>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="modal-actions">
            <button type="button" className="glass-btn" onClick={onClose} disabled={saving}>
              Cancel
            </button>
            <button type="submit" className="grad-btn" disabled={saving}>
              {saving ? (
                <>
                  <Loader2 className="spin" size={16} aria-hidden="true" /> Creating…
                </>
              ) : (
                "Create Domain"
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

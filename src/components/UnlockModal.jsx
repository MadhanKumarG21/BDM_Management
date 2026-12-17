import { useState } from "react"
import { Eye, EyeOff, Loader2, LockKeyhole, X } from "lucide-react"
import { unlockModuleSession } from "../lib/sheetsApi"

/**
 * Modal prompting for standard email and password to unlock protected modules for this session.
 */
export function UnlockModal({ targetLabel = "Protected Module", onClose, onUnlocked }) {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState("")

  async function handleSubmit(e) {
    e.preventDefault()
    if (checking) return
    setChecking(true)
    setError("")
    try {
      const result = await unlockModuleSession(email, password)
      if (!result?.token) {
        setError("Invalid email or password.")
        setChecking(false)
        return
      }
      onUnlocked(result.token)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not verify credentials.")
      setChecking(false)
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(e) => e.target === e.currentTarget && !checking && onClose()}
    >
      <div
        className="glass-modal compact-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="unlock-modal-title"
      >
        <div className="modal-grad-header">
          <div className="confirm-title-row">
            <span className="lock-grad-icon" aria-hidden="true">
              <LockKeyhole size={20} />
            </span>
            <div>
              <span className="drawer-kicker">MODULE LOCK</span>
              <h2 id="unlock-modal-title">Unlock {targetLabel}</h2>
            </div>
          </div>
          <button
            type="button"
            className="drawer-close-btn"
            onClick={onClose}
            disabled={checking}
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        <form className="modal-form-body" onSubmit={handleSubmit}>
          <p className="confirm-message">
            Enter your standard email and password to unlock protected domains and tables for this browser session.
          </p>

          <label className="field-block full" style={{ marginTop: 14 }}>
            <span>
              Email <em>*</em>
            </span>
            <input
              type="email"
              autoFocus
              autoComplete="email"
              placeholder="name@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={checking}
              required
            />
          </label>

          <label className="field-block full" style={{ marginTop: 12 }}>
            <span>
              Password <em>*</em>
            </span>
            <div className="password-input-wrap">
              <input
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="Enter password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={checking}
                required
              />
              <button
                type="button"
                className="password-toggle-btn"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                disabled={checking}
              >
                {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </label>

          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}

          <div className="modal-actions">
            <button type="button" className="glass-btn" onClick={onClose} disabled={checking}>
              Cancel
            </button>
            <button type="submit" className="grad-btn" disabled={checking}>
              {checking ? (
                <>
                  <Loader2 className="spin" size={16} aria-hidden="true" /> Verifying…
                </>
              ) : (
                "Unlock Session"
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

import { useEffect, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { Check, ChevronDown, Search } from "lucide-react"
import { getOptionTone } from "../lib/tones"

export function CustomSelect({
  value = "",
  onChange,
  options = [],
  placeholder = "Select…",
  searchable = false,
  searchPlaceholder = "Search…",
  showBadges = false,
  allowCustom = false,
  footerAction = null,
  disabled = false,
  compact = false,
  inlineBadge = false,
  ariaLabel,
  className = "",
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [activeIndex, setActiveIndex] = useState(0)
  const [mobileViewport, setMobileViewport] = useState(false)
  const [keyboardAwareStyle, setKeyboardAwareStyle] = useState(null)
  const rootRef = useRef(null)
  const popoverRef = useRef(null)
  const searchRef = useRef(null)

  const normalized = useMemo(
    () =>
      options.map((opt, idx) =>
        typeof opt === "string"
          ? { value: opt, label: opt, tone: getOptionTone(opt, idx) }
          : { ...opt, tone: opt.tone || getOptionTone(opt.value, idx) },
      ),
    [options],
  )

  const filtered = useMemo(() => {
    if (!query.trim()) return normalized
    const q = query.toLowerCase()
    return normalized.filter(
      (o) => o.label.toLowerCase().includes(q) || String(o.value).toLowerCase().includes(q),
    )
  }, [normalized, query])

  const selectedOption = normalized.find((o) => String(o.value) === String(value))

  useEffect(() => {
    const media = window.matchMedia("(max-width: 767.98px)")
    const updateViewport = () => setMobileViewport(media.matches)
    updateViewport()
    if (media.addEventListener) media.addEventListener("change", updateViewport)
    else media.addListener(updateViewport)
    return () => {
      if (media.removeEventListener) media.removeEventListener("change", updateViewport)
      else media.removeListener(updateViewport)
    }
  }, [])

  useEffect(() => {
    const closeSelect = () => {
      setOpen(false)
      setQuery("")
    }
    window.addEventListener("bdm:close-selects", closeSelect)
    return () => window.removeEventListener("bdm:close-selects", closeSelect)
  }, [])

  useEffect(() => {
    if (!open) return
    const handleOutside = (e) => {
      const insideRoot = rootRef.current?.contains(e.target)
      const insidePopover = popoverRef.current?.contains(e.target)
      if (!insideRoot && !insidePopover) {
        setOpen(false)
        setQuery("")
      }
    }
    document.addEventListener("mousedown", handleOutside)
    return () => document.removeEventListener("mousedown", handleOutside)
  }, [open])

  useEffect(() => {
    if (!open || !mobileViewport || (!searchable && !allowCustom)) {
      setKeyboardAwareStyle(null)
      return
    }

    const viewport = window.visualViewport
    const updatePosition = () => {
      const top = viewport?.offsetTop || 0
      const height = viewport?.height || window.innerHeight
      const bottom = Math.max(8, window.innerHeight - top - height + 8)
      setKeyboardAwareStyle({
        top: `${top + 8}px`,
        bottom: `${bottom}px`,
        maxHeight: `${Math.max(0, height - 16)}px`,
      })
    }

    updatePosition()
    viewport?.addEventListener("resize", updatePosition)
    viewport?.addEventListener("scroll", updatePosition)
    window.addEventListener("resize", updatePosition)
    return () => {
      viewport?.removeEventListener("resize", updatePosition)
      viewport?.removeEventListener("scroll", updatePosition)
      window.removeEventListener("resize", updatePosition)
    }
  }, [open, mobileViewport, searchable, allowCustom])

  useEffect(() => {
    if (open && (searchable || allowCustom)) {
      const id = requestAnimationFrame(() => searchRef.current?.focus())
      return () => cancelAnimationFrame(id)
    }
  }, [open, searchable, allowCustom])

  function commitValue(val) {
    onChange?.(val)
    setOpen(false)
    setQuery("")
  }

  function handleKeyDown(e) {
    if (disabled) return
    if (!open) {
      if (e.key === "Enter" || e.key === " " || e.key === "ArrowDown") {
        e.preventDefault()
        setOpen(true)
        setActiveIndex(0)
      }
      return
    }
    if (e.key === "Escape") {
      e.preventDefault()
      setOpen(false)
      setQuery("")
    } else if (e.key === "ArrowDown") {
      e.preventDefault()
      setActiveIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0))
    } else if (e.key === "ArrowUp") {
      e.preventDefault()
      setActiveIndex((prev) => (filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0))
    } else if (e.key === "Enter") {
      e.preventDefault()
      if (filtered[activeIndex]) {
        commitValue(filtered[activeIndex].value)
      } else if (allowCustom && query.trim()) {
        commitValue(query.trim())
      }
    }
  }

  const displayLabel = selectedOption?.label || value || placeholder
  const keyboardSearchable = searchable || allowCustom
  const overlayTarget = mobileViewport
    ? keyboardSearchable
      ? document.body
      : document.querySelector(".bottom-sheet-backdrop .bottom-sheet") ||
        document.querySelector(".modal-backdrop [role='dialog']") ||
        document.querySelector(".drawer-backdrop [role='dialog']") ||
        document.querySelector(".drawer-backdrop")
    : null
  const popover = open && (
    <div
      ref={popoverRef}
      className={`cselect-popover ${mobileViewport ? "mobile-select-popover" : ""} ${keyboardAwareStyle ? "keyboard-aware-popover" : ""}`}
      style={keyboardAwareStyle || undefined}
      role="listbox"
      aria-label={ariaLabel}
    >
      {(searchable || allowCustom) && (
        <div className="cselect-search-wrap">
          <Search size={14} aria-hidden="true" />
          <input
            ref={searchRef}
            type="text"
            className="cselect-search"
            placeholder={allowCustom ? "Type or pick…" : searchPlaceholder}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setActiveIndex(0)
            }}
          />
        </div>
      )}

      <div className="cselect-list">
        {filtered.map((opt, idx) => {
          const isSelected = String(opt.value) === String(value)
          const isActive = idx === activeIndex
          return (
            <button
              key={String(opt.value)}
              type="button"
              role="option"
              aria-selected={isSelected}
              className={`cselect-option ${isSelected ? "selected" : ""} ${isActive ? "focused" : ""}`}
              onMouseEnter={() => setActiveIndex(idx)}
              onClick={() => commitValue(opt.value)}
            >
              {showBadges ? (
                <span className={`tone-pill tone-${opt.tone}`}>
                  <span className="badge-dot" aria-hidden="true" />
                  {opt.label}
                </span>
              ) : (
                <span className="cselect-opt-label">{opt.label}</span>
              )}
              <span className="cselect-opt-right">
                {opt.count !== undefined && <small className="cselect-count">{opt.count}</small>}
                {isSelected && <Check size={14} className="cselect-check" aria-hidden="true" />}
              </span>
            </button>
          )
        })}

        {allowCustom && query.trim() && !filtered.some((o) => o.label.toLowerCase() === query.trim().toLowerCase()) && (
          <button
            type="button"
            className="cselect-option custom-use"
            onClick={() => commitValue(query.trim())}
          >
            Use &ldquo;{query.trim()}&rdquo;
          </button>
        )}

        {filtered.length === 0 && !allowCustom && (
          <div className="cselect-empty">No matching options</div>
        )}
      </div>

      {footerAction && (
        <button
          type="button"
          className="cselect-footer-btn"
          onClick={() => {
            setOpen(false)
            setQuery("")
            footerAction.onClick?.()
          }}
        >
          {footerAction.icon}
          <span>{footerAction.label}</span>
        </button>
      )}
    </div>
  )

  return (
    <div
      ref={rootRef}
      className={`cselect-root ${compact ? "compact" : ""} ${inlineBadge ? "inline-badge" : ""} ${className}`}
      onKeyDown={handleKeyDown}
    >
      {inlineBadge ? (
        <button
          type="button"
          className={`cselect-badge-trigger tone-${selectedOption?.tone || getOptionTone(value)}`}
          onClick={() => !disabled && setOpen((v) => !v)}
          disabled={disabled}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-label={ariaLabel}
        >
          <span className="badge-dot" aria-hidden="true" />
          <span>{displayLabel}</span>
          <ChevronDown size={13} className={`cselect-chevron ${open ? "open" : ""}`} aria-hidden="true" />
        </button>
      ) : (
        <button
          type="button"
          className={`cselect-trigger ${!value ? "placeholder" : ""} ${open ? "open" : ""}`}
          onClick={() => !disabled && setOpen((v) => !v)}
          disabled={disabled}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-label={ariaLabel}
        >
          {showBadges && value ? (
            <span className={`tone-pill tone-${selectedOption?.tone || getOptionTone(value)}`}>
              <span className="badge-dot" aria-hidden="true" />
              {displayLabel}
            </span>
          ) : (
            <span className="cselect-value-text">{displayLabel}</span>
          )}
          <ChevronDown size={15} className={`cselect-chevron ${open ? "open" : ""}`} aria-hidden="true" />
        </button>
      )}

      {popover && (mobileViewport ? createPortal(popover, overlayTarget || document.body) : popover)}
    </div>
  )
}

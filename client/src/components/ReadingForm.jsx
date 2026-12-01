import { useEffect, useId, useRef, useState } from 'react';

export const SLOTS = [
  { value: 'morning_fasting', label: 'Morning fasting' },
  { value: 'after_breakfast', label: 'After breakfast' },
  { value: 'after_lunch', label: 'After lunch' },
  { value: 'after_dinner', label: 'After dinner' },
];

function AlertIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
      <path
        fillRule="evenodd"
        d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM9 6a1 1 0 1 1 2 0v4a1 1 0 1 1-2 0V6Zm1 8a1.25 1.25 0 1 0 0-2.5 1.25 1.25 0 0 0 0 2.5Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

function EditIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5Z" />
    </svg>
  );
}

// Mirrors the server rules in server/src/validation.js so the user sees the
// error before submitting. The server re-checks everything.
export function validateForm({ date, slot, value }) {
  const errors = {};
  if (!date) errors.date = 'Date is required.';
  else if (date > new Date().toISOString().slice(0, 10)) errors.date = 'Date cannot be in the future.';
  if (!slot) errors.slot = 'Slot is required.';
  if (value === '' || value === undefined || value === null) errors.value = 'Value is required.';
  else if (!/^\d+$/.test(String(value).trim())) errors.value = 'Value must be a whole number.';
  else if (Number(value) < 40 || Number(value) > 600) errors.value = 'Value must be between 40 and 600 mg/dl.';
  return errors;
}

export default function ReadingForm({ date, initial, onSubmit, onCancel, submitLabel = 'Save reading' }) {
  const baseId = useId();
  const dateId = `${baseId}-date`;
  const slotId = `${baseId}-slot`;
  const valueId = `${baseId}-value`;
  const dateErrId = `${baseId}-date-error`;
  const slotErrId = `${baseId}-slot-error`;
  const valueHintId = `${baseId}-value-hint`;
  const valueErrId = `${baseId}-value-error`;

  const dateRef = useRef(null);
  const slotRef = useRef(null);
  const valueRef = useRef(null);

  const [form, setForm] = useState({
    date: initial?.date || date,
    slot: initial?.slot || 'morning_fasting',
    value: initial?.value ?? '',
  });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Sync form when switching between readings in edit mode or changing dashboard date.
  useEffect(() => {
    if (initial) {
      setForm({
        date: initial.date || date,
        slot: initial.slot || 'morning_fasting',
        value: initial.value ?? '',
      });
      setErrors({});
      setServerError('');
      valueRef.current?.focus();
    } else {
      setForm((prev) => ({
        ...prev,
        date,
      }));
      setErrors((prev) => (prev.date ? { ...prev, date: '' } : prev));
      setServerError('');
    }
  }, [initial, date]);

  function focusFirstInvalid(errs) {
    if (errs.date) dateRef.current?.focus();
    else if (errs.slot) slotRef.current?.focus();
    else if (errs.value) valueRef.current?.focus();
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const errs = validateForm(form);
    setErrors(errs);
    if (Object.keys(errs).length > 0) {
      focusFirstInvalid(errs);
      return;
    }

    setServerError('');
    setSubmitting(true);
    try {
      await onSubmit({
        date: form.date,
        slot: form.slot,
        value: Number(String(form.value).trim()),
      });
      if (!initial) {
        setForm((prev) => ({ ...prev, value: '' }));
        setErrors({});
      }
    } catch (err) {
      // Server returns { errors: [{field, message}] } — show them per field.
      if (err.errors && Array.isArray(err.errors)) {
        const mapped = {};
        err.errors.forEach((x) => {
          mapped[x.field] = x.message;
        });
        setErrors(mapped);
        focusFirstInvalid(mapped);
      } else {
        setServerError(err.message || 'Could not save reading.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  const todayStr = new Date().toISOString().slice(0, 10);
  const initialSlotLabel = initial
    ? SLOTS.find((s) => s.value === initial.slot)?.label || initial.slot
    : '';
  const valueDescribedBy = [valueHintId, errors.value ? valueErrId : null].filter(Boolean).join(' ');

  return (
    <div className="reading-form-card">
      {initial && (
        <div className="edit-banner">
          <span className="edit-banner-text">
            <EditIcon />
            <span>
              Editing <strong>{initialSlotLabel}</strong> on{' '}
              <span className="tabular-nums">{initial.date}</span>
            </span>
          </span>
          {onCancel && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={onCancel}
              disabled={submitting}
            >
              Cancel edit
            </button>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit} className="reading-form" noValidate>
        <div className="reading-form-fields">
          <div className="field">
            <label htmlFor={dateId} className="field-label">
              Date
            </label>
            <input
              ref={dateRef}
              id={dateId}
              name="date"
              type="date"
              className="input-control tabular-nums"
              value={form.date}
              max={todayStr}
              onChange={(e) => {
                setForm({ ...form, date: e.target.value });
                if (errors.date) setErrors((prev) => ({ ...prev, date: '' }));
                if (serverError) setServerError('');
              }}
              aria-invalid={errors.date ? 'true' : 'false'}
              aria-describedby={errors.date ? dateErrId : undefined}
              required
            />
            {errors.date && (
              <span id={dateErrId} className="field-error">
                <AlertIcon />
                <span>{errors.date}</span>
              </span>
            )}
          </div>

          <div className="field">
            <label htmlFor={slotId} className="field-label">
              Slot
            </label>
            <select
              ref={slotRef}
              id={slotId}
              name="slot"
              className="select-control"
              value={form.slot}
              onChange={(e) => {
                setForm({ ...form, slot: e.target.value });
                if (errors.slot) setErrors((prev) => ({ ...prev, slot: '' }));
                if (serverError) setServerError('');
              }}
              aria-invalid={errors.slot ? 'true' : 'false'}
              aria-describedby={errors.slot ? slotErrId : undefined}
              required
            >
              {SLOTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
            {errors.slot && (
              <span id={slotErrId} className="field-error">
                <AlertIcon />
                <span>{errors.slot}</span>
              </span>
            )}
          </div>

          <div className="field">
            <div className="field-header">
              <label htmlFor={valueId} className="field-label">
                Value (mg/dl)
              </label>
              <span id={valueHintId} className="field-hint tabular-nums">
                40–600
              </span>
            </div>
            <input
              ref={valueRef}
              id={valueId}
              name="value"
              type="text"
              inputMode="numeric"
              enterKeyHint="done"
              autoComplete="off"
              className="input-control tabular-nums"
              value={form.value}
              placeholder="e.g. 120"
              onChange={(e) => {
                setForm({ ...form, value: e.target.value });
                if (errors.value) setErrors((prev) => ({ ...prev, value: '' }));
                if (serverError) setServerError('');
              }}
              aria-invalid={errors.value ? 'true' : 'false'}
              aria-describedby={valueDescribedBy}
              required
            />
            {errors.value && (
              <span id={valueErrId} className="field-error">
                <AlertIcon />
                <span>{errors.value}</span>
              </span>
            )}
          </div>
        </div>

        {serverError && (
          <div role="alert" className="alert alert-error">
            <div className="alert-body">
              <span className="alert-icon">
                <AlertIcon />
              </span>
              <span>{serverError}</span>
            </div>
          </div>
        )}

        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? (initial ? 'Updating…' : 'Saving…') : submitLabel}
          </button>
          {onCancel && (
            <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={submitting}>
              Cancel
            </button>
          )}
        </div>
      </form>
    </div>
  );
}

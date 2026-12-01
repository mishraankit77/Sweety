// Shared validation for readings — used by the API routes AND the client form
// mirrors these rules. Every rule is enforced server-side; the UI only
// repeats them so the user sees the error before submitting.

const SLOTS = [
  'morning_fasting',
  'after_breakfast',
  'after_lunch',
  'after_dinner',
];

const SLOT_LABELS = {
  morning_fasting: 'Morning fasting',
  after_breakfast: 'After breakfast',
  after_lunch: 'After lunch',
  after_dinner: 'After dinner',
};

const MIN_VALUE = 40;
const MAX_VALUE = 600;
const MAX_PER_DAY = 4;

function isValidDateString(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  if (Number(s.slice(0, 4)) < 1900) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

function isFutureDate(dateStr) {
  // Compare calendar dates in UTC so timezone never flips a "today" reading.
  const today = new Date().toISOString().slice(0, 10);
  return dateStr > today;
}

/**
 * Validate a reading payload. Returns an array of { field, message }.
 * Empty array = valid. `existing` is the user's readings for that date
 * (for duplicate-slot / max-per-day checks); pass [] on create when the
 * caller has not loaded them, and let the DB UNIQUE constraint be the
 * backstop — routes below always load them, so both layers apply.
 */
function validateReading({ date, slot, value }, existing = []) {
  const errors = [];

  if (!date) {
    errors.push({ field: 'date', message: 'Date is required.' });
  } else if (!isValidDateString(date)) {
    errors.push({ field: 'date', message: 'Date must be in YYYY-MM-DD format.' });
  } else if (isFutureDate(date)) {
    errors.push({ field: 'date', message: 'Date cannot be in the future.' });
  }

  if (!slot) {
    errors.push({ field: 'slot', message: 'Slot is required.' });
  } else if (!SLOTS.includes(slot)) {
    errors.push({ field: 'slot', message: 'Slot must be one of: Morning fasting, After breakfast, After lunch, After dinner.' });
  }

  if (value === undefined || value === null || value === '') {
    errors.push({ field: 'value', message: 'Value is required.' });
  } else if ((typeof value !== 'number' && typeof value !== 'string') || !Number.isInteger(Number(value)) || String(value).trim() === '' || !/^-?\d+$/.test(String(value).trim())) {
    errors.push({ field: 'value', message: 'Value must be a whole number.' });
  } else if (Number(value) < MIN_VALUE || Number(value) > MAX_VALUE) {
    errors.push({ field: 'value', message: `Value must be between ${MIN_VALUE} and ${MAX_VALUE} mg/dl.` });
  }

  if (errors.length === 0 && existing.length > 0) {
    if (existing.some((r) => r.slot === slot)) {
      errors.push({ field: 'slot', message: 'You already have a reading for this slot on this date.' });
    } else if (existing.length >= MAX_PER_DAY) {
      errors.push({ field: 'date', message: 'You can record at most 4 readings per day.' });
    }
  }

  return errors;
}

module.exports = { SLOTS, SLOT_LABELS, MIN_VALUE, MAX_VALUE, MAX_PER_DAY, isValidDateString, isFutureDate, validateReading };

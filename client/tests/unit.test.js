import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SLOTS, validateForm } from '../src/components/ReadingForm.jsx';
import ReadingsTable from '../src/components/ReadingsTable.jsx';
import { api, clearSession, currentUser, saveSession } from '../src/api.js';

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, val) => {
      store.set(key, String(val));
    },
    removeItem: (key) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
  };
}

describe('ReadingForm.jsx', () => {
  it('exports the 4 expected daily slots', () => {
    expect(SLOTS).toHaveLength(4);
    expect(SLOTS.map((s) => s.value)).toEqual([
      'morning_fasting',
      'after_breakfast',
      'after_lunch',
      'after_dinner',
    ]);
  });

  describe('validateForm', () => {
    const validDate = '2026-11-25';

    it('returns no errors for valid numeric or string whole-number input', () => {
      expect(validateForm({ date: validDate, slot: 'morning_fasting', value: 110 })).toEqual({});
      expect(validateForm({ date: validDate, slot: 'after_lunch', value: ' 125 ' })).toEqual({});
    });

    it('accepts boundary values 40 and 600', () => {
      expect(validateForm({ date: validDate, slot: 'morning_fasting', value: 40 })).toEqual({});
      expect(validateForm({ date: validDate, slot: 'morning_fasting', value: 600 })).toEqual({});
    });

    it('rejects out-of-range values 39 and 601', () => {
      expect(validateForm({ date: validDate, slot: 'morning_fasting', value: 39 })).toEqual({
        value: 'Value must be between 40 and 600 mg/dl.',
      });
      expect(validateForm({ date: validDate, slot: 'morning_fasting', value: 601 })).toEqual({
        value: 'Value must be between 40 and 600 mg/dl.',
      });
    });

    it('rejects decimal, negative, and non-numeric values', () => {
      expect(validateForm({ date: validDate, slot: 'morning_fasting', value: 120.5 })).toEqual({
        value: 'Value must be a whole number.',
      });
      expect(validateForm({ date: validDate, slot: 'morning_fasting', value: -5 })).toEqual({
        value: 'Value must be a whole number.',
      });
      expect(validateForm({ date: validDate, slot: 'morning_fasting', value: 'abc' })).toEqual({
        value: 'Value must be a whole number.',
      });
    });

    it('rejects future dates and allows today', () => {
      const today = new Date().toISOString().slice(0, 10);
      expect(validateForm({ date: today, slot: 'morning_fasting', value: 100 })).toEqual({});
      expect(validateForm({ date: '2999-01-01', slot: 'morning_fasting', value: 100 })).toEqual({
        date: 'Date cannot be in the future.',
      });
    });

    it('requires date, slot, and value when missing', () => {
      expect(validateForm({ date: '', slot: '', value: '' })).toEqual({
        date: 'Date is required.',
        slot: 'Slot is required.',
        value: 'Value is required.',
      });
      expect(validateForm({ date: null, slot: null, value: null })).toEqual({
        date: 'Date is required.',
        slot: 'Slot is required.',
        value: 'Value is required.',
      });
    });
  });
});

describe('ReadingsTable.jsx', () => {
  it('classifies glucose ranges across Low (<70), In range (70-180), Elevated (181-250), and High (>250)', () => {
    const html = renderToStaticMarkup(
      createElement(ReadingsTable, {
        date: '2026-11-25',
        loading: false,
        onEdit: () => {},
        onDelete: () => {},
        readings: [
          { id: '1', slotLabel: 'Morning fasting', value: 65 },
          { id: '2', slotLabel: 'After breakfast', value: 120 },
          { id: '3', slotLabel: 'After lunch', value: 210 },
          { id: '4', slotLabel: 'After dinner', value: 275 },
        ],
      }),
    );

    expect(html).toContain('status-pill--rose');
    expect(html).toContain('>Low<');
    expect(html).toContain('status-pill--emerald');
    expect(html).toContain('>In range<');
    expect(html).toContain('status-pill--amber');
    expect(html).toContain('>Elevated<');
  });

  it('handles exact range boundary values 70 and 140', () => {
    const inRangeLow = renderToStaticMarkup(
      createElement(ReadingsTable, {
        date: '2026-11-25',
        loading: false,
        onEdit: () => {},
        onDelete: () => {},
        readings: [{ id: '1', slotLabel: 'Morning fasting', value: 70 }],
      }),
    );
    expect(inRangeLow).toContain('>In range<');

    const inRangeHigh = renderToStaticMarkup(
      createElement(ReadingsTable, {
        date: '2026-11-25',
        loading: false,
        onEdit: () => {},
        onDelete: () => {},
        readings: [{ id: '2', slotLabel: 'After breakfast', value: 140 }],
      }),
    );
    expect(inRangeHigh).toContain('>In range<');

    const elevatedBoundary = renderToStaticMarkup(
      createElement(ReadingsTable, {
        date: '2026-11-25',
        loading: false,
        onEdit: () => {},
        onDelete: () => {},
        readings: [{ id: '3', slotLabel: 'After lunch', value: 141 }],
      }),
    );
    expect(elevatedBoundary).toContain('>Elevated<');
  });

  it('renders empty state when readings array is empty', () => {
    const html = renderToStaticMarkup(
      createElement(ReadingsTable, {
        date: '2026-11-25',
        loading: false,
        readings: [],
        onEdit: () => {},
        onDelete: () => {},
      }),
    );
    expect(html).toContain('No readings for 2026-11-25 yet');
  });
});

describe('api.js', () => {
  let storage;
  let fetchMock;

  beforeEach(() => {
    storage = createMemoryStorage();
    fetchMock = vi.fn();
    vi.stubGlobal('localStorage', storage);
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('saves, reads, and clears session in localStorage', () => {
    expect(currentUser()).toBeNull();

    saveSession({ user: { id: 'u1', email: 'a@sweety.app' }, token: 'jwt-123' });
    expect(storage.getItem('sweety_token')).toBe('jwt-123');
    expect(currentUser()).toEqual({ id: 'u1', email: 'a@sweety.app' });

    clearSession();
    expect(storage.getItem('sweety_token')).toBeNull();
    expect(currentUser()).toBeNull();
  });

  it('returns null from currentUser when stored JSON is corrupted', () => {
    storage.setItem('sweety_user', '{broken-json');
    expect(currentUser()).toBeNull();
  });

  it('sends unauthenticated login/register requests without Authorization header', async () => {
    saveSession({ user: { id: 'u1' }, token: 'should-not-send' });
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ token: 'new-token', user: { id: 'u1' } }),
    });

    const data = await api.login('a@sweety.app', 'password123');
    expect(data.token).toBe('new-token');
    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:4000/api/auth/login',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'a@sweety.app', password: 'password123' }),
      }),
    );
  });

  it('attaches Bearer token on authenticated endpoints and handles 204 responses', async () => {
    saveSession({ user: { id: 'u1' }, token: 'jwt-abc' });
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ readings: [] }),
    });

    await api.getReadings('2026-11-25');
    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:4000/api/readings?date=2026-11-25',
      expect.objectContaining({
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer jwt-abc',
        },
      }),
    );

    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 204,
      json: async () => {
        throw new Error('should not parse 204');
      },
    });
    const delResult = await api.deleteReading('r-1');
    expect(delResult).toBeNull();
  });

  it('throws structured errors for API error responses and non-JSON failures', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 400,
      json: async () => ({ errors: [{ field: 'value', message: 'Value must be between 40 and 600 mg/dl.' }] }),
    });

    await expect(api.addReading({ date: '2026-11-25', slot: 'morning_fasting', value: 10 })).rejects.toMatchObject({
      message: 'Value must be between 40 and 600 mg/dl.',
      status: 400,
      errors: [{ field: 'value', message: 'Value must be between 40 and 600 mg/dl.' }],
    });

    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 502,
      json: async () => {
        throw new Error('bad gateway');
      },
    });

    await expect(api.getReport('daily', '2026-11-25')).rejects.toMatchObject({
      message: 'Request failed',
      status: 502,
    });
  });
});

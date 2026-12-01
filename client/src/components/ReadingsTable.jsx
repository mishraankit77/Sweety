import { useId } from 'react';

const SLOT_ORDER = {
  morning_fasting: 0,
  after_breakfast: 1,
  after_lunch: 2,
  after_dinner: 3,
};

function getRangeStatus(value) {
  if (value < 70) {
    return { label: 'Low', tone: 'rose', icon: 'down' };
  }
  if (value <= 140) {
    return { label: 'In range', tone: 'emerald', icon: 'check' };
  }
  return { label: 'Elevated', tone: 'amber', icon: 'up' };
}

function StatusIcon({ type }) {
  if (type === 'check') {
    return (
      <svg width="13" height="13" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
        <path
          fillRule="evenodd"
          d="M16.704 5.29a1 1 0 0 1 .006 1.414l-7.25 7.3a1 1 0 0 1-1.42 0l-3.75-3.77a1 1 0 1 1 1.42-1.41l3.04 3.05 6.54-6.58a1 1 0 0 1 1.414 0Z"
          clipRule="evenodd"
        />
      </svg>
    );
  }
  if (type === 'down') {
    return (
      <svg width="13" height="13" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
        <path
          fillRule="evenodd"
          d="M10 3a1 1 0 0 1 1 1v9.586l2.293-2.293a1 1 0 1 1 1.414 1.414l-4 4a1 1 0 0 1-1.414 0l-4-4a1 1 0 1 1 1.414-1.414L9 13.586V4a1 1 0 0 1 1-1Z"
          clipRule="evenodd"
        />
      </svg>
    );
  }
  return (
    <svg width="13" height="13" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
      <path
        fillRule="evenodd"
        d="M10 17a1 1 0 0 1-1-1V6.414L6.707 8.707a1 1 0 0 1-1.414-1.414l4-4a1 1 0 0 1 1.414 0l4 4a1 1 0 0 1-1.414 1.414L11 6.414V16a1 1 0 0 1-1 1Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

function RangeBadge({ value }) {
  const status = getRangeStatus(value);
  return (
    <span className={`status-pill status-pill--${status.tone}`}>
      <StatusIcon type={status.icon} />
      <span>{status.label}</span>
    </span>
  );
}

export default function ReadingsTable({
  date,
  readings,
  loading,
  editingId = null,
  headingId,
  onEdit,
  onDelete,
}) {
  const captionId = useId();
  const regionLabelId = headingId || captionId;

  if (loading && readings.length === 0) {
    return (
      <div className="empty-state" aria-busy="true">
        <div className="skeleton-block" style={{ inlineSize: '12rem', blockSize: '1.125rem' }} />
        <div className="skeleton-block" style={{ inlineSize: '100%', blockSize: '2.75rem' }} />
      </div>
    );
  }

  if (readings.length === 0) {
    return (
      <div className="empty-state">
        <p className="empty-state-title">No readings for {date} yet</p>
        <p>Add your first blood-glucose reading above — up to 4 readings per day.</p>
      </div>
    );
  }

  const orderedReadings = [...readings].sort(
    (a, b) => (SLOT_ORDER[a.slot] ?? 99) - (SLOT_ORDER[b.slot] ?? 99),
  );

  return (
    <>
      <div
        tabIndex={0}
        role="region"
        aria-labelledby={regionLabelId}
        className="table-wrapper"
      >
        <table className="readings-table">
          <caption id={captionId} className="visually-hidden">
            Blood-glucose readings for {date}
          </caption>
          <thead>
            <tr>
              <th scope="col">Slot</th>
              <th scope="col">Glucose</th>
              <th scope="col">Range</th>
              <th scope="col" className="col-actions">Actions</th>
            </tr>
          </thead>
          <tbody>
            {orderedReadings.map((r) => (
              <tr key={r.id} className={editingId === r.id ? 'is-editing' : undefined}>
                <th scope="row">{r.slotLabel}</th>
                <td>
                  <span className="reading-value-group">
                    <span className="reading-value tabular-nums">{r.value}</span>
                    <span className="reading-unit">mg/dl</span>
                  </span>
                </td>
                <td>
                  <RangeBadge value={r.value} />
                </td>
                <td className="col-actions">
                  <div className="row-actions">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      aria-label={`Edit ${r.slotLabel} reading (${r.value} mg/dl)`}
                      onClick={() => onEdit(r)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger-ghost btn-sm"
                      aria-label={`Delete ${r.slotLabel} reading (${r.value} mg/dl)`}
                      onClick={() => onDelete(r)}
                    >
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="table-footnote">
        Reference range shown: <span className="tabular-nums">70–140 mg/dl</span> (Low &lt; 70, Elevated &gt; 140).
      </p>
    </>
  );
}

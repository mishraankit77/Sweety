import { useCallback, useEffect, useId, useRef } from 'react';

function TrashAlertIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
      <line x1="10" y1="11" x2="10" y2="17" />
      <line x1="14" y1="11" x2="14" y2="17" />
    </svg>
  );
}

export default function ConfirmDeleteDialog({ target, deleting, error, onConfirm, onCancel }) {
  const dialogRef = useRef(null);
  const cancelBtnRef = useRef(null);
  const titleId = useId();
  const descId = useId();

  const setCancelRef = useCallback((el) => {
    cancelBtnRef.current = el;
    if (el) {
      el.setAttribute('autofocus', '');
    }
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (target) {
      if (!dialog.open) {
        dialog.showModal();
      }
      cancelBtnRef.current?.focus();
    } else if (dialog.open) {
      dialog.returnValue = '';
      dialog.close();
    }
  }, [target]);

  function handleDialogCancel(e) {
    if (deleting) {
      e.preventDefault();
    }
  }

  function handleDialogClose(e) {
    e.currentTarget.returnValue = '';
    if (!deleting) {
      onCancel();
    }
  }

  function handleCancelClick() {
    if (deleting) return;
    const dialog = dialogRef.current;
    if (dialog?.open) {
      dialog.close('cancel');
    } else {
      onCancel();
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="confirm-dialog"
      aria-labelledby={titleId}
      aria-describedby={descId}
      onCancel={handleDialogCancel}
      onClose={handleDialogClose}
    >
      <div className="dialog-body">
        <div className="dialog-header">
          <span className="dialog-icon">
            <TrashAlertIcon />
          </span>
          <div>
            <h1 id={titleId} className="dialog-title">
              Delete this reading?
            </h1>
            <p id={descId} className="dialog-copy">
              This permanently removes the reading from your log and recalculates your reports.
            </p>
          </div>
        </div>

        {target && (
          <div className="dialog-summary">
            {target.slotLabel} · {target.value} mg/dl · {target.date}
          </div>
        )}

        {error && (
          <div role="alert" className="alert alert-error">
            <span>{error}</span>
          </div>
        )}

        <div className="dialog-actions">
          <button
            ref={setCancelRef}
            type="button"
            className="btn btn-secondary"
            onClick={handleCancelClick}
            disabled={deleting}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={onConfirm}
            disabled={deleting}
          >
            {deleting ? 'Deleting…' : 'Delete reading'}
          </button>
        </div>
      </div>
    </dialog>
  );
}

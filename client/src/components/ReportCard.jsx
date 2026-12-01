export default function ReportCard({ title, report, loading = false }) {
  if (loading) {
    return (
      <article className="card report-card" aria-busy="true" aria-label={`Loading ${title} report`}>
        <div className="report-card-header">
          <h3 className="report-card-title">{title}</h3>
          <div className="skeleton-block" style={{ inlineSize: '7.5rem', blockSize: '1rem' }} />
        </div>
        <div className="stat-grid">
          <div className="skeleton-block" style={{ inlineSize: '100%', blockSize: '3.75rem' }} />
          <div className="skeleton-block" style={{ inlineSize: '100%', blockSize: '3.75rem' }} />
          <div className="skeleton-block" style={{ inlineSize: '100%', blockSize: '3.75rem' }} />
          <div className="skeleton-block" style={{ inlineSize: '100%', blockSize: '3.75rem' }} />
        </div>
      </article>
    );
  }

  if (!report) return null;

  return (
    <article className="card report-card">
      <div className="report-card-header">
        <h3 className="report-card-title">{title}</h3>
        {report.from && report.to && (
          <span className="report-range">
            {report.from} → {report.to}
          </span>
        )}
      </div>

      {report.count === 0 ? (
        <div className="empty-state">
          <p>No readings yet for this period — add a reading to see your report here.</p>
        </div>
      ) : (
        <dl className="stat-grid">
          <div className="stat-tile">
            <dt>Highest</dt>
            <dd>
              {report.highest} <span className="stat-unit">mg/dl</span>
            </dd>
          </div>
          <div className="stat-tile">
            <dt>Lowest</dt>
            <dd>
              {report.lowest} <span className="stat-unit">mg/dl</span>
            </dd>
          </div>
          <div className="stat-tile stat-tile--highlight">
            <dt>Average</dt>
            <dd>
              {report.average} <span className="stat-unit">mg/dl</span>
            </dd>
          </div>
          <div className="stat-tile">
            <dt>Readings</dt>
            <dd>{report.count}</dd>
          </div>
        </dl>
      )}
    </article>
  );
}

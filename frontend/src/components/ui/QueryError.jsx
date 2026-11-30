export function QueryError({ message, onRetry }) {
  return (
    <div className="query-error">
      <p className="field-error" role="alert">{message}</p>
      {onRetry ? (
        <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>Reintentar</button>
      ) : null}
    </div>
  );
}

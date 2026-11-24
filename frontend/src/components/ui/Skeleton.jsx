export function SkeletonBlock({ height = '1.25rem', width = '100%' }) {
  return (
    <div
      className="skeleton"
      style={{ height, width }}
      aria-hidden="true"
    />
  );
}

export function PageSkeleton() {
  return (
    <div style={{ display: 'grid', gap: 'var(--space-lg)' }} aria-busy="true" aria-label="Cargando contenido">
      <div style={{ display: 'grid', gap: 'var(--space-sm)' }}>
        <SkeletonBlock height="2rem" width="260px" />
        <SkeletonBlock height="1rem" width="380px" />
      </div>
      <div className="kpi-bento">
        <SkeletonBlock height="120px" />
        <SkeletonBlock height="120px" />
        <SkeletonBlock height="120px" />
        <SkeletonBlock height="120px" />
      </div>
      <SkeletonBlock height="320px" />
    </div>
  );
}

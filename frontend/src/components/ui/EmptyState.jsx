export function EmptyState({ icon: Icon, title, description, action = null }) {
  return (
    <div
      className="surface-panel"
      style={{
        padding: 'var(--space-2xl) var(--space-lg)',
        display: 'grid',
        justifyItems: 'center',
        textAlign: 'center',
        gap: 'var(--space-sm)',
      }}
    >
      {Icon ? (
        <div
          style={{
            width: 48,
            height: 48,
            borderRadius: 'var(--radius-md)',
            backgroundColor: 'var(--accent-primary-soft)',
            color: 'var(--accent-primary)',
            display: 'grid',
            placeItems: 'center',
            marginBottom: 'var(--space-xs)',
          }}
          aria-hidden="true"
        >
          <Icon size={24} />
        </div>
      ) : null}
      <h3>{title}</h3>
      <p style={{ color: 'var(--ink-secondary)', fontSize: 'var(--text-sm)', maxWidth: '46ch' }}>
        {description}
      </p>
      {action ? <div style={{ marginTop: 'var(--space-sm)' }}>{action}</div> : null}
    </div>
  );
}

import { useId } from 'react';

/**
 * Tabla responsiva accesible (modern-web-guidance/responsive-table):
 * - Contenedor role="region" tabindex="0" con container-type: inline-size.
 * - Cabeceras sticky y fila primaria <th scope="row">.
 * - En < 600px de ancho de contenedor cambia automáticamente a tarjetas con data-label.
 */
export function ResponsiveTable({ caption, columns, rows, rowKey, empty = null }) {
  const captionId = useId();

  if (!rows || rows.length === 0) {
    return empty;
  }

  return (
    <div
      tabIndex={0}
      role="region"
      aria-labelledby={captionId}
      className="table-wrapper"
    >
      <table className="data-table">
        <caption id={captionId}>{caption}</caption>
        <thead>
          <tr>
            {columns.map((col) => (
              <th key={col.key} scope="col">
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)}>
              {columns.map((col, idx) => {
                const content = col.render ? col.render(row) : row[col.key];
                if (idx === 0) {
                  return (
                    <th key={col.key} scope="row">
                      {content}
                    </th>
                  );
                }
                return (
                  <td key={col.key} data-label={col.label}>
                    {content}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

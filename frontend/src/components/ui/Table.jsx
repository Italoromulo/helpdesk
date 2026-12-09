export function Table({
  columns = [],
  data = [],
  keyField = 'id',
  onRowClick,
  loading = false,
  emptyState = null,
  className = '',
}) {
  if (!loading && data.length === 0 && emptyState) {
    return emptyState;
  }

  return (
    <div
      className={[
        'overflow-x-auto rounded-lg border border-slate-200 bg-white',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
        <thead className="bg-slate-50">
          <tr>
            {columns.map((col) => (
              <th
                key={col.key}
                scope="col"
                className={[
                  'px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500',
                  col.headerClassName || '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200 bg-white">
          {loading ? (
            <tr>
              <td colSpan={columns.length} className="px-4 py-8 text-center text-slate-500">
                Carregando...
              </td>
            </tr>
          ) : (
            data.map((row, rowIndex) => {
              const rowKey = row?.[keyField] ?? rowIndex;
              return (
                <tr
                  key={rowKey}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={
                    onRowClick
                      ? 'cursor-pointer transition-colors hover:bg-slate-50'
                      : 'transition-colors hover:bg-slate-50/50'
                  }
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={[
                        'px-4 py-3 text-slate-700',
                        col.cellClassName || '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                    >
                      {col.render ? col.render(row) : row?.[col.key]}
                    </td>
                  ))}
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}

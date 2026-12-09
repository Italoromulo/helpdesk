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
        'overflow-x-auto rounded-lg border border-[#E4E5E1] bg-white shadow-xs',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <table className="min-w-full divide-y divide-[#E4E5E1] text-left text-sm">
        <thead className="bg-[#F6F7F5]">
          <tr>
            {columns.map((col) => (
              <th
                key={col.key}
                scope="col"
                className={[
                  'px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-[#5A626A]',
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
        <tbody className="divide-y divide-[#E4E5E1] bg-white">
          {loading ? (
            <tr>
              <td colSpan={columns.length} className="px-4 py-10 text-center text-sm text-[#5A626A]">
                <div className="inline-flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="h-4 w-4 animate-spin rounded-full border-2 border-[#E4E5E1] border-t-[#0F5C4D]"
                  />
                  <span>Carregando...</span>
                </div>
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
                      ? 'cursor-pointer transition-colors duration-100 hover:bg-[#F6F7F5]/90'
                      : 'transition-colors duration-100 hover:bg-[#F6F7F5]/50'
                  }
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={[
                        'px-4 py-3 text-[#14171A]',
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

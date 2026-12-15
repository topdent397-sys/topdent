export default function DataTable({ columns, rows, empty = 'لا توجد بيانات لعرضها.' }) {
  if (!rows?.length) {
    return (
      <div className="rounded-2xl border border-dashed border-secondary-200 bg-white p-12 text-center text-sm font-medium text-secondary-500 shadow-card">
        {empty}
      </div>
    );
  }
  return (
    <div className="overflow-x-auto rounded-2xl border border-secondary-100 bg-white shadow-card">
      <table className="min-w-full text-sm">
        <thead>
          <tr className="border-b border-secondary-100 bg-secondary-50/90 text-right text-xs text-secondary-600">
            {columns.map((column) => (
              <th key={column.key} className="whitespace-nowrap px-4 py-3.5 font-black">
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-secondary-100">
          {rows.map((row, index) => (
            <tr key={row.id || index} className="transition-colors hover:bg-primary-50/35">
              {columns.map((column) => (
                <td key={column.key} className="px-4 py-3.5 align-middle text-secondary-800">
                  {typeof column.render === 'function' ? column.render(row) : row[column.key] ?? '—'}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

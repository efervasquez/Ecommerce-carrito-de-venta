import React from 'react';
import styles from './DataTable.module.css';

export interface DataTableColumn<T = Record<string, React.ReactNode>> {
  key: string;
  header: React.ReactNode;
  numeric?: boolean;
  align?: 'left' | 'right' | 'center';
  render?: (row: T, index: number) => React.ReactNode;
}

export interface DataTableProps<T = Record<string, React.ReactNode>>
  extends Omit<React.TableHTMLAttributes<HTMLTableElement>, 'children'> {
  caption?: React.ReactNode;
  columns?: DataTableColumn<T>[];
  rows?: T[];
  data?: T[];
  rowKey?: (row: T, index: number) => React.Key;
  emptyMessage?: string;
  wrapperClassName?: string;
  children?: React.ReactNode;
}

export function DataTable<T = Record<string, React.ReactNode>>({
  caption,
  columns,
  rows,
  data,
  rowKey,
  emptyMessage = 'Sin registros.',
  className,
  wrapperClassName,
  children,
  ...props
}: DataTableProps<T>): React.ReactElement {
  const wrapperClasses = [styles.wrapper, wrapperClassName].filter(Boolean).join(' ');
  const tableClasses = [styles.table, className].filter(Boolean).join(' ');
  const items = rows ?? data;

  return (
    <div className={wrapperClasses}>
      <table className={tableClasses} {...props}>
        {caption && <caption>{caption}</caption>}
        {columns ? (
          <>
            <thead>
              <tr>
                {columns.map((column) => {
                  const isNumeric = column.numeric || column.align === 'right';
                  return (
                    <th
                      key={column.key}
                      scope="col"
                      className={isNumeric ? `${styles.numeric} tabular-nums` : undefined}
                    >
                      {column.header}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {!items || items.length === 0 ? (
                <tr>
                  <td colSpan={columns.length}>{emptyMessage}</td>
                </tr>
              ) : (
                items.map((row, rowIndex) => (
                  <tr key={rowKey ? rowKey(row, rowIndex) : rowIndex}>
                    {columns.map((column) => {
                      const isNumeric = column.numeric || column.align === 'right';
                      const cellValue = column.render
                        ? column.render(row, rowIndex)
                        : ((row as Record<string, React.ReactNode>)[column.key] ?? '—');
                      return (
                        <td
                          key={column.key}
                          className={isNumeric ? `${styles.numeric} tabular-nums` : undefined}
                        >
                          {cellValue}
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </>
        ) : (
          children
        )}
      </table>
    </div>
  );
}

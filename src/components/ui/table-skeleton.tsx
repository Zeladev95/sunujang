import { Skeleton } from "@/components/ui/skeleton";
import { TableBody, TableCell, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

type TableSkeletonProps = {
  rows?: number;
  columns: number;
  /** Optional per-column class names (e.g. widths) applied to the inner Skeleton */
  cellClassNames?: (string | undefined)[];
};

/**
 * Loading placeholder for tables. Render INSIDE a <Table> in place of <TableBody>.
 *
 * <Table>
 *   <TableHeader>...</TableHeader>
 *   {isPending ? <TableSkeleton columns={6} /> : <TableBody>...</TableBody>}
 * </Table>
 */
export function TableSkeleton({ rows = 6, columns, cellClassNames }: TableSkeletonProps) {
  return (
    <TableBody>
      {Array.from({ length: rows }).map((_, r) => (
        <TableRow
          key={r}
          className="animate-in fade-in"
          style={{ animationDelay: `${r * 40}ms`, animationFillMode: "both" }}
        >
          {Array.from({ length: columns }).map((__, c) => (
            <TableCell key={c}>
              <Skeleton className={cn("h-4 w-full max-w-[160px]", cellClassNames?.[c])} />
            </TableCell>
          ))}
        </TableRow>
      ))}
    </TableBody>
  );
}

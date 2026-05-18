import {
  type ReactNode,
  Children,
  isValidElement,
  memo,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

type BreakpointCols =
  | number
  | { default: number; [breakpoint: number]: number };

interface MasonryProps {
  breakpointCols?: BreakpointCols;
  className?: string;
  columnClassName?: string;
  children?: ReactNode;
}

const DEFAULT_COLUMNS = 2;

function getColumnCountFromWidth(
  width: number,
  breakpointCols: BreakpointCols | undefined,
): number {
  if (breakpointCols == null || typeof breakpointCols === "number") {
    return parseInt(String(breakpointCols), 10) || DEFAULT_COLUMNS;
  }

  const columns = breakpointCols.default || DEFAULT_COLUMNS;

  const sortedBreakpoints = Object.entries(breakpointCols)
    .filter(([k]) => k !== "default")
    .map(
      ([k, v]) => [parseInt(k, 10), v] as const,
    )
    .sort(([a], [b]) => a - b);

  for (const [breakpoint, colCount] of sortedBreakpoints) {
    if (width <= breakpoint) {
      return Math.max(1, colCount);
    }
  }

  return Math.max(1, columns);
}

function getItemKey(item: ReactNode, index: number): string {
  if (isValidElement(item) && item.key != null) {
    return String(item.key);
  }
  return `__idx_${index}`;
}

const MasonryItem = memo(function MasonryItem({
  children,
  "data-key": dataKey,
}: {
  children: ReactNode;
  "data-key"?: string;
}) {
  return (
    <div
      data-key={dataKey}
      style={{
        contentVisibility: "auto",
        containIntrinsicSize: "auto 500px",
      }}
    >
      {children}
    </div>
  );
});

export function Masonry({
  breakpointCols,
  className,
  columnClassName,
  children,
}: MasonryProps) {
  const id = useId();
  const measureRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const itemHeights = useRef<Map<string, number>>(new Map());
  const [assignments, setAssignments] = useState<Map<string, number>>(
    new Map(),
  );
  const [columnCount, setColumnCount] = useState(() =>
    getColumnCountFromWidth(
      typeof window !== "undefined" ? window.innerWidth : 1024,
      breakpointCols,
    ),
  );
  const [measurementVersion, setMeasurementVersion] = useState(0);

  useEffect(() => {
    let timeoutId: ReturnType<typeof setTimeout>;

    const handleResize = () => {
      clearTimeout(timeoutId);
      timeoutId = setTimeout(() => {
        const newCount = getColumnCountFromWidth(
          window.innerWidth,
          breakpointCols,
        );
        if (newCount !== columnCount) {
          setAssignments(new Map());
          setColumnCount(newCount);
        }
      }, 50);
    };

    window.addEventListener("resize", handleResize);
    return () => {
      window.removeEventListener("resize", handleResize);
      clearTimeout(timeoutId);
    };
  }, [breakpointCols, columnCount]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    let debounceTimeout: ReturnType<typeof setTimeout>;

    const observer = new ResizeObserver(() => {
      clearTimeout(debounceTimeout);
      debounceTimeout = setTimeout(() => {
        const changedKeys: string[] = [];
        const items = Array.from(
          container.querySelectorAll<HTMLElement>("[data-key]"),
        );
        for (const el of items) {
          const key = el.dataset.key;
          if (!key) {
            continue;
          }
          const newHeight = el.offsetHeight;
          const oldHeight = itemHeights.current.get(key);
          if (oldHeight !== newHeight) {
            itemHeights.current.delete(key);
            changedKeys.push(key);
          }
        }
        if (changedKeys.length > 0) {
          setAssignments((prev) => {
            const next = new Map(prev);
            for (const key of changedKeys) {
              next.delete(key);
            }
            return next;
          });
          setMeasurementVersion((v) => v + 1);
        }
      }, 100);
    });

    observer.observe(container);

    return () => {
      observer.disconnect();
      clearTimeout(debounceTimeout);
    };
  }, []);

  const items = Children.toArray(children);
  const itemKeys = useMemo(
    () => items.map((item, i) => getItemKey(item, i)),
    [items],
  );

  useLayoutEffect(() => {
    const unmeasuredItems: { key: string; item: ReactNode }[] = [];
    for (let i = 0; i < items.length; i++) {
      const key = itemKeys[i]!;
      const item = items[i];
      if (!itemHeights.current.has(key)) {
        unmeasuredItems.push({ key, item });
      }
    }

    if (!measureRef.current || unmeasuredItems.length === 0) {
      return;
    }

    const measureChildren = measureRef.current.children;
    for (let i = 0; i < measureChildren.length; i++) {
      const el = measureChildren[i] as HTMLElement;
      const key = el.dataset.key;
      if (key && !itemHeights.current.has(key)) {
        itemHeights.current.set(key, el.offsetHeight);
      }
    }

    setAssignments((prev) => {
      const unassignedKeys = itemKeys.filter((key) => !prev.has(key));
      if (unassignedKeys.length === 0) {
        return prev;
      }

      const columnHeights: number[] = Array(columnCount).fill(0);

      for (const key of itemKeys) {
        const col = prev.get(key);
        if (col !== undefined && columnHeights[col] !== undefined) {
          const height = itemHeights.current.get(key) ?? 0;
          columnHeights[col] += height + 16;
        }
      }

      const next = new Map(prev);

      for (const key of unassignedKeys) {
        const height = itemHeights.current.get(key) ?? 180;

        let shortestCol = 0;
        for (let j = 1; j < columnCount; j++) {
          const currentHeight = columnHeights[j];
          const shortestHeight = columnHeights[shortestCol];
          if (
            currentHeight !== undefined &&
            shortestHeight !== undefined &&
            currentHeight < shortestHeight
          ) {
            shortestCol = j;
          }
        }

        next.set(key, shortestCol);
        const currentShortestHeight = columnHeights[shortestCol];
        if (currentShortestHeight !== undefined) {
          columnHeights[shortestCol] =
            currentShortestHeight + height + 16;
        }
      }

      return next;
    });
  }, [itemKeys, columnCount, measurementVersion]);

  const allAssigned = itemKeys.every((key) => assignments.has(key));

  const columns: ReactNode[][] = Array.from({ length: columnCount }, () => []);

  if (allAssigned) {
    for (let i = 0; i < items.length; i++) {
      const key = itemKeys[i]!;
      const col = assignments.get(key) ?? 0;
      columns[col]?.push(
        <MasonryItem key={key} data-key={key}>
          {items[i]}
        </MasonryItem>,
      );
    }
  }

  return (
    <>
      {!allAssigned && items.length > 0 && (
        <div
          ref={measureRef}
          style={{
            position: "absolute",
            visibility: "hidden",
            pointerEvents: "none",
            left: 0,
            right: 0,
          }}
          className={columnClassName}
        >
          {items.map((item, i) => (
            <div key={itemKeys[i]!} data-key={itemKeys[i]!}>
              {item}
            </div>
          ))}
        </div>
      )}
      <div ref={containerRef} className={className}>
        {columns.map((colItems, colIndex) => (
          <div
            key={`${id}-col-${colIndex}`}
            className={columnClassName}
            style={{ flex: "1 1 0%" }}
          >
            {colItems}
          </div>
        ))}
      </div>
    </>
  );
}

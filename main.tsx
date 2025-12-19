import {
  type ReactNode,
  Children,
  isValidElement,
  useEffect,
  useId,
  useLayoutEffect,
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
  if (typeof breakpointCols !== "object") {
    return parseInt(String(breakpointCols), 10) || DEFAULT_COLUMNS;
  }

  let matchedBreakpoint = Infinity;
  let columns = breakpointCols.default || DEFAULT_COLUMNS;

  for (const breakpoint in breakpointCols) {
    const optBreakpoint = parseInt(breakpoint, 10);
    if (
      optBreakpoint > 0 &&
      width <= optBreakpoint &&
      optBreakpoint < matchedBreakpoint
    ) {
      matchedBreakpoint = optBreakpoint;
      columns = breakpointCols[optBreakpoint] ?? DEFAULT_COLUMNS;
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

export function Masonry({
  breakpointCols,
  className,
  columnClassName,
  children,
}: MasonryProps) {
  const id = useId();
  const measureRef = useRef<HTMLDivElement>(null);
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
          itemHeights.current.clear();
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

  const items = Children.toArray(children);
  const itemKeys = items.map((item, i) => getItemKey(item, i));

  const unmeasuredItems: { key: string; item: ReactNode }[] = [];
  for (let i = 0; i < items.length; i++) {
    const key = itemKeys[i]!;
    const item = items[i];
    if (!itemHeights.current.has(key)) {
      unmeasuredItems.push({ key, item });
    }
  }

  useLayoutEffect(() => {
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

    const unassignedKeys = itemKeys.filter((key) => !assignments.has(key));
    if (unassignedKeys.length === 0) {
      return;
    }

    const columnHeights: number[] = Array(columnCount).fill(0);

    for (const key of itemKeys) {
      const col = assignments.get(key);
      if (col !== undefined && columnHeights[col] !== undefined) {
        const height = itemHeights.current.get(key) ?? 0;
        columnHeights[col] += height + 16;
      }
    }

    const newAssignments = new Map(assignments);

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

      newAssignments.set(key, shortestCol);
      const currentShortestHeight = columnHeights[shortestCol];
      if (currentShortestHeight !== undefined) {
        columnHeights[shortestCol] = currentShortestHeight + height + 16;
      }
    }

    setAssignments(newAssignments);
  }, [itemKeys, columnCount, assignments]);

  const allAssigned = itemKeys.every((key) => assignments.has(key));

  const columns: ReactNode[][] = Array.from({ length: columnCount }, () => []);

  if (allAssigned) {
    for (let i = 0; i < items.length; i++) {
      const key = itemKeys[i]!;
      const col = assignments.get(key) ?? 0;
      columns[col]?.push(<div key={key}>{items[i]}</div>);
    }
  }

  const columnKeys = [
    `${id}-a`,
    `${id}-b`,
    `${id}-c`,
    `${id}-d`,
    `${id}-e`,
    `${id}-f`,
  ];

  return (
    <>
      {unmeasuredItems.length > 0 && (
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
          {unmeasuredItems.map(({ key, item }) => (
            <div key={key} data-key={key}>
              {item}
            </div>
          ))}
        </div>
      )}
      <div className={className}>
        {columns.map((colItems, colIndex) => (
          <div
            key={columnKeys[colIndex]}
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

import {
  Children,
  Fragment,
  cloneElement,
  isValidElement,
  useEffect,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type ReactElement,
  type ReactNode,
} from "react";
import { ChevronDown, ChevronUp, ChevronsUpDown } from "lucide-react";
import { RANKS } from "../career/catalog";
import "./sorting.css";

type Value = string | number | null | undefined;
type Sort = { key: string; descending: boolean };
const collator = new Intl.Collator("zh-CN", { numeric: true });
const ranks = new Map(RANKS.map((r) => [r.name, r.level]));

// 展示值允许省略单位、带千分位或使用“万两”。特殊格式可在 td 上指定原值。
function cellValue(value: string): Value {
  const text = value.trim();
  if (/^(?:—|–|-|待任|暂无|代理官员)?$/.test(text)) return null;
  if (ranks.has(text)) return ranks.get(text);
  const compact = text.replace(/[\s,，]/g, "").replace(/−/g, "-");
  const tenure = compact.match(/^(?:(\d+)年)?(\d+)个?月$/);
  if (tenure) return Number(tenure[1] ?? 0) * 12 + Number(tenure[2]);
  const num = compact.match(
    /^(?:[^\d+-]+(?=[+-]))?([+-]?\d+(?:\.\d+)?)(万|亿)?(?:两|岁|人|级|石|%|份|次|天|点|月|年)?$/,
  );
  return num
    ? Number(num[1]) * (num[2] === "万" ? 1e4 : num[2] === "亿" ? 1e8 : 1)
    : text;
}

function ordered<T>(rows: T[], value: (row: T) => Value, descending: boolean) {
  return rows
    .map((row) => ({ row, key: value(row) }))
    .sort(({ key: a }, { key: b }) => {
      // 空缺始终排在末尾。同值保留原始顺序，避免排序改变实际任免和选中项。
      if (a == null || a === "") return b == null || b === "" ? 0 : 1;
      if (b == null || b === "") return -1;
      const delta =
        typeof a === "number" && typeof b === "number"
          ? a - b
          : collator.compare(String(a), String(b));
      return descending ? -delta : delta;
    })
    .map(({ row }) => row);
}

function useSort<T extends HTMLElement>(scope?: string | number) {
  const [sort, setSort] = useState<Sort>();
  const ref = useRef<T>(null);
  useEffect(() => {
    setSort(undefined);
    const details = ref.current?.closest("details");
    if (!details) return;
    const reset = () => {
      if (!details.open) setSort(undefined);
    };
    details.addEventListener("toggle", reset);
    return () => details.removeEventListener("toggle", reset);
  }, [scope]);
  const toggle = (key: string) =>
    setSort((s) => ({ key, descending: s?.key === key && !s.descending }));
  return { sort, ref, toggle };
}

function arrow(sort: Sort | undefined, key: string) {
  const Icon =
    sort?.key !== key
      ? ChevronsUpDown
      : sort.descending
        ? ChevronDown
        : ChevronUp;
  return <Icon size={13} aria-hidden="true" strokeWidth={2.4} />;
}

// 卡片与列表也用相同的升降序规则，只有显示顺序随之改变。
export function useListSort<T>(
  rows: T[],
  columns: Record<string, (row: T) => Value>,
  label: string,
  scope?: string | number,
) {
  const { sort, toggle, ref } = useSort<HTMLElement>(scope);
  const getter = sort && columns[sort.key];
  return {
    rows: sort && getter ? ordered(rows, getter, sort.descending) : rows,
    sorted: !!getter,
    controls: rows.length > 1 && (
      <section
        className="list-sort"
        role="group"
        aria-label={label + "排序"}
        ref={ref}
      >
        {Object.keys(columns).map((key) => (
          <button
            type="button"
            key={key}
            aria-pressed={sort?.key === key}
            aria-label={"按" + key + "排序"}
            title={
              sort?.key === key && !sort.descending ? "从大到小" : "从小到大"
            }
            onClick={() => toggle(key)}
          >
            {key}
            {arrow(sort, key)}
          </button>
        ))}
      </section>
    ),
  };
}

type Element = ReactElement<{
  children?: ReactNode;
  value?: string | number;
  "data-sort-value"?: Value;
  "data-no-sort"?: boolean;
  "aria-sort"?: "ascending" | "descending" | "none";
  scope?: string;
}>;

// React.Children 展平 map 产生的数组，但保留 Fragment。表头和行按同一规则展开。
function elements(children: ReactNode): Element[] {
  return Children.toArray(children).flatMap((node): Element[] => {
    if (!isValidElement<Element["props"]>(node)) return [];
    return node.type === Fragment ? elements(node.props.children) : [node];
  });
}

function content(children: ReactNode): string {
  return Children.toArray(children)
    .map((node) => {
      if (!isValidElement<Element["props"]>(node)) return String(node);
      return node.props.value ?? content(node.props.children);
    })
    .join("");
}

function readColumn(row: Element, index: number): Value {
  const cell = elements(row.props.children)[index];
  if (!cell) return null;
  if ("data-sort-value" in cell.props) return cell.props["data-sort-value"];
  return cellValue(content(cell.props.children));
}

const actionHeaders = /^(操作|主将|采证|差错标记|签批|施政|任免)$/;
export function SortableTable({
  children,
  ...props
}: ComponentPropsWithoutRef<"table">) {
  const { sort, toggle, ref } = useSort<HTMLTableElement>();
  function header(cell: Element, index: number) {
    const label = content(cell.props.children).trim();
    if (!label || cell.props["data-no-sort"] || actionHeaders.test(label))
      return cloneElement(cell, { key: index });
    const key = String(index);
    const active = sort?.key === key;
    return cloneElement(
      cell,
      {
        key: index,
        scope: "col",
        "aria-sort": active
          ? sort.descending
            ? "descending"
            : "ascending"
          : "none",
      },
      <button
        type="button"
        className="column-sort"
        title={active && !sort.descending ? "从大到小" : "从小到大"}
        onClick={() => toggle(key)}
      >
        {cell.props.children}
        {arrow(sort, key)}
      </button>,
    );
  }
  return (
    <table {...props} ref={ref}>
      {elements(children).map((part) => {
        if (part.type === "thead")
          return cloneElement(
            part,
            {},
            elements(part.props.children).map((tr) =>
              cloneElement(tr, {}, elements(tr.props.children).map(header)),
            ),
          );
        if (part.type !== "tbody") return part;
        const rows = elements(part.props.children);
        return cloneElement(
          part,
          {},
          sort
            ? ordered(
                rows,
                (row) => readColumn(row, Number(sort.key)),
                sort.descending,
              )
            : rows,
        );
      })}
    </table>
  );
}

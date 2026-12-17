import { Check, ChevronDown } from "lucide-react";
import {
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

export interface SelectOption<T extends string> {
  value: T;
  label: string;
}

/** 选项面板与按钮的间距、离窗口边缘的最小距离、最大高度（像素）。 */
const GAP = 6;
const EDGE = 12;
const MAX_LIST_HEIGHT = 280;

/**
 * 按方向键移动当前项。纯函数，便于测试。
 * 返回 null 表示这个按键不移动高亮项。
 */
export function moveIndex(current: number, key: string, count: number): number | null {
  if (count === 0) return null;
  if (key === "ArrowDown") return Math.min(count - 1, current + 1);
  if (key === "ArrowUp") return Math.max(0, current - 1);
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  return null;
}

/**
 * 主题化下拉框，替代系统原生的 select（原生弹出列表无法改样式）。
 * 采用 WAI-ARIA “仅选择的组合框”模式：焦点始终在按钮上，用 aria-activedescendant 指示高亮项。
 * 选项面板用 popover 放进浏览器顶层，不会被窗口框体或弹窗的滚动区域裁剪。
 * 键盘：Enter / 空格 / ↓ 打开，↑↓ Home End 移动，Enter 选择，Esc 关闭（不会连带关闭外层弹窗或详情）。
 */
export function Select<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled = false,
  icon,
  variant = "field",
}: {
  label: string;
  value: T;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
  disabled?: boolean;
  icon?: ReactNode;
  /** pill：筛选栏里的胶囊样式；field：表单里的输入框样式。 */
  variant?: "pill" | "field";
}) {
  const id = useId();
  const listId = `${id}-list`;
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [position, setPosition] = useState({ left: 0, top: 0, width: 0, maxHeight: 0 });
  const selectedIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );
  const current = options[selectedIndex];

  const close = useCallback(() => {
    setOpen(false);
    list.current?.hidePopover?.();
  }, []);

  function openList() {
    const rect = button.current?.getBoundingClientRect();
    if (!rect) return;
    const below = window.innerHeight - rect.bottom - GAP - EDGE;
    const above = rect.top - GAP - EDGE;
    // 下方放不下且上方空间更大时向上展开。
    const upward = below < Math.min(MAX_LIST_HEIGHT, options.length * 40) && above > below;
    const maxHeight = Math.min(MAX_LIST_HEIGHT, upward ? above : below);
    setPosition({
      left: Math.min(rect.left, window.innerWidth - Math.max(rect.width, 160) - EDGE),
      top: upward ? rect.top - GAP - maxHeight : rect.bottom + GAP,
      width: rect.width,
      maxHeight,
    });
    setActive(selectedIndex);
    setOpen(true);
  }

  // 面板挂载后放进顶层并显示；关闭时从顶层移除。
  useEffect(() => {
    if (open) list.current?.showPopover?.();
  }, [open]);

  // 点击外部、滚动或窗口尺寸变化时关闭，避免面板和按钮错位。
  useEffect(() => {
    if (!open) return;
    function onPointer(event: PointerEvent) {
      const target = event.target as Node;
      if (!button.current?.contains(target) && !list.current?.contains(target)) close();
    }
    function onScroll(event: Event) {
      if (!list.current?.contains(event.target as Node)) close();
    }
    document.addEventListener("pointerdown", onPointer, true);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", onPointer, true);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", close);
    };
  }, [open, close]);

  // 键盘移动高亮项时让它保持在可视范围内。
  useEffect(() => {
    if (open)
      list.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  function choose(index: number) {
    const option = options[index];
    close();
    if (option && option.value !== value) onChange(option.value);
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (!open) {
      if (["Enter", " ", "ArrowDown", "ArrowUp"].includes(event.key)) {
        event.preventDefault();
        openList();
      }
      return;
    }
    const next = moveIndex(active, event.key, options.length);
    if (next !== null) {
      event.preventDefault();
      setActive(next);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      choose(active);
    } else if (event.key === "Escape") {
      // 只关闭面板：不让外层弹窗的 Esc 关闭，也不触发全局“关闭详情”快捷键。
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === "Tab") {
      close();
    }
  }

  return (
    <>
      <button
        ref={button}
        type="button"
        role="combobox"
        className={`select-trigger ${variant} ${open ? "is-open" : ""}`}
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open ? `${id}-option-${active}` : undefined}
        disabled={disabled}
        onClick={() => (open ? close() : openList())}
        onKeyDown={onKeyDown}
      >
        {icon}
        <span className="select-value">{current?.label}</span>
        <ChevronDown size={15} className="select-chevron" />
      </button>
      {open && (
        <div
          ref={list}
          id={listId}
          role="listbox"
          aria-label={label}
          popover="manual"
          className="select-list"
          style={{
            left: position.left,
            top: position.top,
            minWidth: Math.max(position.width, 160),
            maxHeight: position.maxHeight,
          }}
        >
          {options.map((option, index) => {
            const selected = index === selectedIndex;
            return (
              <div
                key={option.value}
                id={`${id}-option-${index}`}
                data-index={index}
                role="option"
                tabIndex={-1}
                aria-selected={selected}
                className={`select-option ${index === active ? "is-active" : ""} ${selected ? "is-selected" : ""}`}
                // 按下时阻止失焦，焦点留在按钮上，键盘操作不中断。
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setActive(index)}
                onClick={() => choose(index)}
                onKeyDown={() => {}}
              >
                <span title={option.label}>{option.label}</span>
                {selected && <Check size={15} />}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

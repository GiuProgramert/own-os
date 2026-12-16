import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import {
  addDays,
  paraguayNow,
  paraguayToday,
  startOfWeek,
  type MovementResponse,
  type MovementsWeekResponse,
} from "@repo/shared";
import { ArrowLeftRight, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { financesApi } from "@/lib/finances/api";
import {
  atMinutes,
  BLOCK_MINUTES,
  hasTime,
  HOUR_HEIGHT,
  layoutDay,
  minutesAt,
  minutesOf,
  NO_TIME_VISIBLE,
  weekDays,
  weekdayLabel,
  weekLabel,
} from "@/lib/finances/calendar";
import { formatGs, formatLocalDateTime } from "@/lib/finances/format";
import { cn } from "@/lib/utils";
import { useIsNarrow } from "@/lib/use-is-narrow";

/** Pixels a mouse has to move before a press becomes a drag. */
const DRAG_THRESHOLD = 4;
/** How long a touch has to press before it drags (spec 5.6). */
const LONG_PRESS_MS = 250;
const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

interface WeekCalendarProps {
  week: MovementsWeekResponse;
  /** The day shown on narrow screens. */
  selectedDay: string | undefined;
  onSelectDay: (day: string) => void;
  onWeekChange: (monday: string) => void;
  onOpen: (movement: MovementResponse) => void;
  /** After a movement was moved: reload without losing the scroll. */
  onMoved: () => void;
}

interface Drag {
  movement: MovementResponse;
  x: number;
  y: number;
  /** Pointer distance from the block's top, so the block drops where it's shown. */
  grabOffsetY: number;
}

/** The movements calendar view (spec 5.6): a week, one day at a time on narrow screens. */
export function WeekCalendar({
  week,
  selectedDay,
  onSelectDay,
  onWeekChange,
  onOpen,
  onMoved,
}: WeekCalendarProps) {
  const isNarrow = useIsNarrow();
  const today = paraguayToday();
  const days = weekDays(week.week);
  const defaultDay = days.includes(today) ? today : week.week;
  const narrowDay = selectedDay && days.includes(selectedDay) ? selectedDay : defaultDay;
  const visibleDays = isNarrow ? [narrowDay] : days;
  const [showAllNoTime, setShowAllNoTime] = useState(false);
  const [overflow, setOverflow] = useState<MovementResponse[] | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  // Dates changed here but not reloaded yet: shown at once (optimistic).
  const [moved, setMoved] = useState<Record<string, string>>({});
  const [moveError, setMoveError] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const suppressClick = useRef(false);
  const now = useNow();

  // On opening, the grid starts at 07:00.
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 7 * HOUR_HEIGHT;
  }, []);

  const movements = week.items.map((movement) => {
    const key = movement.transferId ?? movement.id;
    const date = moved[key];

    return date ? { ...movement, date } : movement;
  });
  const byDay = (day: string) => movements.filter((movement) => movement.date.startsWith(day));

  async function move(movement: MovementResponse, date: string) {
    if (date === movement.date) return;

    const key = movement.transferId ?? movement.id;

    setMoveError(false);
    setMoved((current) => ({ ...current, [key]: date }));

    try {
      await financesApi.moveMovement(movement.id, date);
      onMoved();
    } catch {
      setMoved((current) => {
        const next = { ...current };

        delete next[key];

        return next;
      });
      setMoveError(true);
    }
  }

  /** Where the pointer is: a day column, the «Sin hora» band or a day of the strip. */
  function drop(current: Drag) {
    const target = document
      .elementFromPoint(current.x, current.y)
      ?.closest<HTMLElement>("[data-drop-day]");

    if (!target) return;

    const day = target.dataset.dropDay as string;
    const kind = target.dataset.dropKind;
    const { movement } = current;

    if (kind === "no-time") {
      void move(movement, `${day}T00:00`);
    } else if (kind === "strip") {
      void move(movement, `${day}${movement.date.slice(10)}`);
    } else {
      const top = current.y - current.grabOffsetY - target.getBoundingClientRect().top;

      void move(movement, atMinutes(day, minutesAt(top)));
    }
  }

  function startPress(event: ReactPointerEvent<HTMLElement>, movement: MovementResponse) {
    if (event.button !== 0) return;

    const startX = event.clientX;
    const startY = event.clientY;
    const grabOffsetY = event.clientY - event.currentTarget.getBoundingClientRect().top;
    const isTouch = event.pointerType === "touch";
    let active: Drag | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const activate = (x: number, y: number) => {
      active = { movement, x, y, grabOffsetY };
      setDrag(active);
    };

    if (isTouch) timer = setTimeout(() => activate(startX, startY), LONG_PRESS_MS);

    const handleMove = (moveEvent: PointerEvent) => {
      const distance = Math.hypot(moveEvent.clientX - startX, moveEvent.clientY - startY);

      if (!active) {
        if (!isTouch && distance > DRAG_THRESHOLD) activate(moveEvent.clientX, moveEvent.clientY);
        // A touch that moves before the long press is a scroll, not a drag.
        if (isTouch && distance > DRAG_THRESHOLD * 2) cleanup();

        return;
      }

      moveEvent.preventDefault();
      active = { ...active, x: moveEvent.clientX, y: moveEvent.clientY };
      setDrag(active);
    };

    const handleUp = () => {
      cleanup();

      if (!active) return;

      suppressClick.current = true;
      setDrag(null);
      drop(active);
    };

    function cleanup() {
      clearTimeout(timer);
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleUp);
    }

    window.addEventListener("pointermove", handleMove, { passive: false });
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleUp);
  }

  function open(movement: MovementResponse) {
    // A drag ends with a click on the block: it isn't an «open».
    if (suppressClick.current) {
      suppressClick.current = false;

      return;
    }

    onOpen(movement);
  }

  const blockProps = (movement: MovementResponse) => ({
    onPointerDown: (event: ReactPointerEvent<HTMLElement>) => startPress(event, movement),
    onClick: () => open(movement),
  });

  return (
    <div className="flex flex-col gap-3 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          size="icon"
          aria-label="Semana anterior"
          onClick={() => onWeekChange(addDays(week.week, -7))}
        >
          <ChevronLeft />
        </Button>
        <Button variant="outline" onClick={() => onWeekChange(startOfWeek(today))}>
          Hoy
        </Button>
        <Button
          variant="outline"
          size="icon"
          aria-label="Semana siguiente"
          onClick={() => onWeekChange(addDays(week.week, 7))}
        >
          <ChevronRight />
        </Button>
        <h2 className="text-lg font-medium">{weekLabel(week.week)}</h2>
      </div>

      {week.truncated && (
        <p className="text-sm text-muted-foreground">
          Se muestran los primeros 1000 movimientos de esta semana.
        </p>
      )}
      {week.items.length === 0 && (
        <p className="text-sm text-muted-foreground">No hay movimientos en esta semana.</p>
      )}
      {moveError && (
        <p role="alert" className="text-sm text-destructive">
          No se pudo mover el movimiento.
        </p>
      )}

      {isNarrow && (
        <div className="grid grid-cols-7 gap-1">
          {days.map((day) => (
            <button
              key={day}
              type="button"
              data-drop-day={day}
              data-drop-kind="strip"
              aria-pressed={day === narrowDay}
              className={cn(
                "flex flex-col items-center rounded-lg py-1 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring",
                day === narrowDay && "bg-accent text-accent-foreground",
                day === today && "font-semibold text-primary",
              )}
              onClick={() => onSelectDay(day)}
            >
              <span>{weekdayLabel(day)}</span>
              <span className="text-sm">{Number(day.slice(8, 10))}</span>
            </button>
          ))}
        </div>
      )}

      <div ref={scrollRef} className="max-h-[70vh] overflow-y-auto">
        {/* Day headers and «Sin hora» stay on top, in the same scroll area so the columns line up. */}
        <div
          className="sticky top-0 z-20 grid bg-card text-xs"
          style={{ gridTemplateColumns: `3.5rem repeat(${visibleDays.length}, minmax(0, 1fr))` }}
        >
          <div />
          {visibleDays.map((day) => (
            <div key={day} className="flex flex-col items-center pb-2">
              <span className="text-muted-foreground">{weekdayLabel(day)}</span>
              <span
                className={cn(
                  "grid size-7 place-items-center rounded-full text-base",
                  day === today && "bg-primary text-primary-foreground",
                )}
              >
                {Number(day.slice(8, 10))}
              </span>
            </div>
          ))}

          <div className="border-t py-1 pr-2 text-muted-foreground">Sin hora</div>
          {visibleDays.map((day) => {
            const noTime = byDay(day).filter((movement) => !hasTime(movement.date));
            const shown = showAllNoTime ? noTime : noTime.slice(0, NO_TIME_VISIBLE);
            const hidden = noTime.length - shown.length;

            return (
              <div
                key={day}
                data-drop-day={day}
                data-drop-kind="no-time"
                className="flex min-h-9 flex-col gap-1 border-t border-l p-1"
              >
                {shown.map((movement) => (
                  <Block key={movement.id} movement={movement} compact {...blockProps(movement)} />
                ))}
                {hidden > 0 && (
                  <button
                    type="button"
                    className="text-left text-muted-foreground hover:text-foreground"
                    onClick={() => setShowAllNoTime(true)}
                  >
                    +{hidden} más
                  </button>
                )}
                {showAllNoTime && noTime.length > NO_TIME_VISIBLE && (
                  <button
                    type="button"
                    className="text-left text-muted-foreground hover:text-foreground"
                    onClick={() => setShowAllNoTime(false)}
                  >
                    Mostrar menos
                  </button>
                )}
              </div>
            );
          })}
        </div>
        <div
          className="relative grid text-xs"
          style={{ gridTemplateColumns: `3.5rem repeat(${visibleDays.length}, minmax(0, 1fr))` }}
        >
          <div>
            {HOURS.map((hour) => (
              <div
                key={hour}
                className="-translate-y-2 pr-2 text-right text-muted-foreground"
                style={{ height: HOUR_HEIGHT }}
              >
                {hour > 0 && `${String(hour).padStart(2, "0")}:00`}
              </div>
            ))}
          </div>
          {visibleDays.map((day) => {
            const { blocks, overflows } = layoutDay(
              byDay(day).filter((movement) => hasTime(movement.date)),
            );
            const isToday = day === today;

            return (
              <div
                key={day}
                data-drop-day={day}
                data-drop-kind="grid"
                className="relative border-l"
                style={{ height: 24 * HOUR_HEIGHT }}
              >
                {HOURS.map((hour) => (
                  <div
                    key={hour}
                    className="border-t"
                    style={{ height: HOUR_HEIGHT }}
                    aria-hidden
                  />
                ))}
                {blocks.map(({ movement, column, columns }) => (
                  <Block
                    key={movement.id}
                    movement={movement}
                    style={{
                      top: (minutesOf(movement.date) / 60) * HOUR_HEIGHT,
                      height: (BLOCK_MINUTES / 60) * HOUR_HEIGHT,
                      left: `calc(${(column / columns) * 100}% + 2px)`,
                      width: `calc(${100 / columns}% - 4px)`,
                    }}
                    {...blockProps(movement)}
                  />
                ))}
                {overflows.map((item) => (
                  <button
                    key={`${day}-${item.start}`}
                    type="button"
                    className="absolute rounded-md bg-muted px-1 text-left font-medium hover:bg-accent"
                    style={{
                      top: (item.start / 60) * HOUR_HEIGHT,
                      height: (BLOCK_MINUTES / 60) * HOUR_HEIGHT,
                      left: "calc(66.66% + 2px)",
                      width: "calc(33.33% - 4px)",
                    }}
                    onClick={() => setOverflow(item.movements)}
                  >
                    +{item.movements.length}
                  </button>
                ))}
                {isToday && (
                  <div
                    aria-hidden
                    className="pointer-events-none absolute inset-x-0 z-10 h-0.5 bg-destructive"
                    style={{ top: (minutesOf(now) / 60) * HOUR_HEIGHT }}
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {drag && (
        <div
          aria-hidden
          className="pointer-events-none fixed z-50 w-40 rounded-md border bg-card px-2 py-1 text-xs shadow-lg"
          style={{ left: drag.x + 8, top: drag.y - drag.grabOffsetY }}
        >
          {drag.movement.description}
        </div>
      )}

      <Dialog open={overflow !== null} onOpenChange={(next) => !next && setOverflow(null)}>
        <DialogContent showCloseButton={false} className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Movimientos</DialogTitle>
          </DialogHeader>
          <ul className="flex flex-col gap-1">
            {overflow?.map((movement) => (
              <li key={movement.id}>
                <button
                  type="button"
                  className="flex w-full justify-between gap-3 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent"
                  onClick={() => {
                    setOverflow(null);
                    onOpen(movement);
                  }}
                >
                  <span className="truncate">{movement.description}</span>
                  <span className="shrink-0 text-muted-foreground">
                    {formatLocalDateTime(movement.date).slice(-5)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <DialogClose render={<Button variant="outline" />}>Cerrar</DialogClose>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Paraguay's current time, refreshed every minute, for the red line. */
function useNow(): string {
  const [now, setNow] = useState(paraguayNow);

  useEffect(() => {
    const timer = setInterval(() => setNow(paraguayNow()), 60_000);

    return () => clearInterval(timer);
  }, []);

  return now;
}

/** A movement: its type's color, description, time and signed amount. */
function Block({
  movement,
  compact = false,
  style,
  onPointerDown,
  onClick,
}: {
  movement: MovementResponse;
  compact?: boolean;
  style?: React.CSSProperties;
  onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void;
  onClick: () => void;
}) {
  const color = movement.movementType.color;
  const signed = movement.type === "credit" ? movement.amount : -movement.amount;
  const amount = formatGs(signed, { signed: true }).replace("-", "−");

  return (
    <button
      type="button"
      className={cn(
        "flex touch-none items-start gap-1 overflow-hidden rounded-md border-l-4 px-1.5 py-0.5 text-left text-[11px] leading-tight outline-none select-none focus-visible:ring-2 focus-visible:ring-ring",
        !compact && "absolute",
      )}
      // The type's color is data: a solid border and a soft background.
      style={{ ...style, borderLeftColor: color, backgroundColor: `${color}26` }}
      title={movement.description}
      onPointerDown={onPointerDown}
      onClick={onClick}
    >
      {movement.transferId && (
        <ArrowLeftRight aria-label="Transferencia" className="size-3 shrink-0" />
      )}
      <span className="min-w-0">
        <span className="block truncate font-medium">{movement.description}</span>
        {!compact && (
          <span
            className={cn(
              "block truncate",
              movement.type === "credit" ? "text-chart-3" : "text-destructive",
            )}
          >
            {movement.date.slice(11, 16)} · {amount}
          </span>
        )}
      </span>
    </button>
  );
}

import { useState } from "react";
import { paraguayNow, paraguayToday } from "@repo/shared";
import { CalendarDays } from "lucide-react";
import { es } from "react-day-picker/locale";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { formatDay, formatLocalDateTime } from "@/lib/finances/format";
import { cn } from "@/lib/utils";

// Spanish date pickers (spec 5.0). Values are plain strings without a zone:
// `YYYY-MM-DD`, or `YYYY-MM-DDTHH:mm` in Paraguay time. The calendar works with
// local `Date`s only to draw the days, never to store them.

/** From 2000 to ten years ahead, like the original app. */
const START_MONTH = new Date(2000, 0);
const END_MONTH = new Date(new Date().getFullYear() + 10, 11);

function toCalendarDate(day: string): Date | undefined {
  if (!day) return undefined;

  const year = Number(day.slice(0, 4));
  const month = Number(day.slice(5, 7));
  const dayOfMonth = Number(day.slice(8, 10));

  return new Date(year, month - 1, dayOfMonth);
}

function fromCalendarDate(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const dayOfMonth = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${dayOfMonth}`;
}

interface PickerProps {
  id?: string;
  value: string;
  invalid?: boolean;
  disabled?: boolean;
  className?: string;
  "aria-describedby"?: string;
  onChange: (value: string) => void;
}

function TriggerButton({
  text,
  placeholder,
  ...props
}: Omit<PickerProps, "value" | "onChange"> & { text: string | null; placeholder: string }) {
  return (
    <PopoverTrigger
      render={
        <Button
          id={props.id}
          type="button"
          variant="outline"
          disabled={props.disabled}
          aria-invalid={props.invalid}
          aria-describedby={props["aria-describedby"]}
          className={cn(
            "h-10 w-full justify-between bg-background px-3 font-normal",
            !text && "text-muted-foreground",
            props.className,
          )}
        />
      }
    >
      {text ?? placeholder}
      <CalendarDays className="text-muted-foreground" />
    </PopoverTrigger>
  );
}

/** «Fecha»: a day, `YYYY-MM-DD`. Picking a day closes it; `clearable` adds «Borrar» (value `""`). */
export function DatePicker({
  value,
  onChange,
  clearable = false,
  ...props
}: PickerProps & { clearable?: boolean }) {
  const [open, setOpen] = useState(false);

  function pick(day: string) {
    onChange(day);
    setOpen(false);
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <TriggerButton
        {...props}
        text={value ? formatDay(value) : null}
        placeholder="Elegí una fecha"
      />
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          locale={es}
          captionLayout="dropdown"
          startMonth={START_MONTH}
          endMonth={END_MONTH}
          selected={toCalendarDate(value)}
          defaultMonth={toCalendarDate(value || paraguayToday())}
          onSelect={(date) => date && pick(fromCalendarDate(date))}
        />
        <div className="flex justify-between border-t p-2">
          <Button type="button" variant="ghost" size="sm" onClick={() => pick(paraguayToday())}>
            Hoy
          </Button>
          {clearable && value && (
            <Button type="button" variant="ghost" size="sm" onClick={() => pick("")}>
              Borrar
            </Button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/**
 * «Fecha» with time: `YYYY-MM-DDTHH:mm`. Picking a day doesn't close it, so
 * the time can be set too; «Listo» closes it.
 */
export function DateTimePicker({ value, onChange, ...props }: PickerProps) {
  const [open, setOpen] = useState(false);
  const day = value.slice(0, 10);
  const time = value.slice(11, 16) || "00:00";
  const timeId = `${props.id ?? "date"}-time`;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <TriggerButton
        {...props}
        text={value ? formatDateAndTime(value) : null}
        placeholder="Elegí fecha y hora"
      />
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          locale={es}
          captionLayout="dropdown"
          startMonth={START_MONTH}
          endMonth={END_MONTH}
          selected={toCalendarDate(day)}
          defaultMonth={toCalendarDate(day || paraguayToday())}
          onSelect={(date) => date && onChange(`${fromCalendarDate(date)}T${time}`)}
        />
        <div className="flex items-end gap-2 border-t p-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={timeId}>Hora</Label>
            <Input
              id={timeId}
              type="time"
              className="h-8 w-28"
              value={time}
              onChange={(event) => {
                const nextTime = event.target.value || "00:00";

                onChange(`${day || paraguayToday()}T${nextTime}`);
              }}
            />
          </div>
          <Button type="button" variant="ghost" size="sm" onClick={() => onChange(paraguayNow())}>
            Ahora
          </Button>
          <Button type="button" size="sm" className="ml-auto" onClick={() => setOpen(false)}>
            Listo
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** `dd/mm/yyyy, HH:mm`, always with the time: it's being edited. */
function formatDateAndTime(value: string): string {
  const time = value.slice(11, 16);
  const hasTime = time !== "00:00";

  return hasTime ? formatLocalDateTime(value) : `${formatDay(value.slice(0, 10))}, 00:00`;
}

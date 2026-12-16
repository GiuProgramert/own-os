import { Fragment } from "react";
import { ColorLabel } from "@/components/finances/color-dot";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { ColorOption } from "@/lib/finances/options";
import { cn } from "@/lib/utils";

interface ColorSelectProps {
  id?: string;
  options: ColorOption[];
  value: string | null;
  placeholder: string;
  invalid?: boolean;
  disabled?: boolean;
  className?: string;
  "aria-describedby"?: string;
  onChange: (value: string) => void;
}

/** A select whose options are names with a color dot (accounts, movement types). */
export function ColorSelect({
  options,
  value,
  placeholder,
  invalid,
  className,
  onChange,
  ...props
}: ColorSelectProps) {
  const selected = options.find((option) => option.value === value);
  const groups = groupOptions(options);

  return (
    <Select
      value={value ?? ""}
      onValueChange={(next) => {
        if (typeof next === "string" && next) onChange(next);
      }}
      disabled={props.disabled}
    >
      <SelectTrigger
        id={props.id}
        aria-invalid={invalid}
        aria-describedby={props["aria-describedby"]}
        className={cn("w-full", className)}
      >
        <SelectValue placeholder={placeholder}>
          {() =>
            selected ? (
              selected.color ? (
                <ColorLabel color={selected.color} name={selected.label} />
              ) : (
                selected.label
              )
            ) : (
              <span className="text-muted-foreground">{placeholder}</span>
            )
          }
        </SelectValue>
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false} align="start">
        {groups.map(({ group, options: groupOptions }, index) => (
          <Fragment key={group ?? index}>
            <SelectGroup>
              {group && <SelectLabel>{group}</SelectLabel>}
              {groupOptions.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.color ? (
                    <ColorLabel color={option.color} name={option.label} />
                  ) : (
                    option.label
                  )}
                </SelectItem>
              ))}
            </SelectGroup>
          </Fragment>
        ))}
      </SelectContent>
    </Select>
  );
}

function groupOptions(options: ColorOption[]) {
  const groups: { group?: string; options: ColorOption[] }[] = [];
  for (const option of options) {
    const last = groups.at(-1);
    if (last && last.group === option.group) last.options.push(option);
    else groups.push({ group: option.group, options: [option] });
  }

  return groups;
}

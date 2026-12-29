"use client";

import { useEffect, useState } from "react";
import { format, parseISO } from "date-fns";
import { CalendarIcon, Clock3 } from "lucide-react";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { portalInputClass } from "@/components/dashboard/portal/portal-design-tokens";
import { cn } from "@/lib/utils";

const fieldTriggerClass = cn(
  portalInputClass,
  "flex h-10 w-full items-center gap-2.5 border bg-card px-3 text-[1rem] [@media(pointer:coarse)]:h-11 text-foreground group-focus-within:border-ring group-focus-within:ring-2 group-focus-within:ring-ring group-focus-within:ring-offset-1"
);

const placeholderClass = "text-muted-foreground";
const valueClass = "text-foreground";

const HOUR_OPTIONS = Array.from({ length: 24 }, (_, hour) =>
  hour.toString().padStart(2, "0")
);

const MINUTE_OPTIONS = ["00", "15", "30", "45"];

function formatDateLabel(value: string) {
  return format(parseISO(value), "dd/MM/yyyy");
}

function normalizeTimeValue(raw: string) {
  if (!raw) return "";
  const [hour = "", minute = ""] = raw.split(":");
  if (!hour || !minute) return "";
  return `${hour.padStart(2, "0")}:${minute.padStart(2, "0")}`;
}

function prefersSelectTimePicker() {
  if (typeof window === "undefined") return true;

  const ua = navigator.userAgent;
  const isWebKitWithoutChrome =
    (/Safari/.test(ua) && !/Chrome|Chromium|Edg|OPR|Brave/.test(ua)) ||
    /iPhone|iPad|iPod/.test(ua);

  if (isWebKitWithoutChrome) return true;

  const input = document.createElement("input");
  input.type = "time";
  return typeof input.showPicker !== "function";
}

type OptionalDateFieldProps = {
  id?: string;
  label?: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  disabled?: boolean;
  min?: string;
};

export function OptionalDateField({
  id,
  label,
  value,
  onChange,
  error,
  disabled = false,
  min,
}: OptionalDateFieldProps) {
  return (
    <div className="space-y-2">
      <div className="ctrl-field space-y-2">
      {label ? (
        <Label htmlFor={id} className={"text-[1rem] font-semibold text-foreground"}>
          {label}
        </Label>
      ) : null}
      <div
        className={cn(
          "group ctrl-field-box relative h-10 w-full [@media(pointer:coarse)]:h-11",
          disabled && "cursor-not-allowed opacity-50"
        )}
        data-empty={value ? undefined : ""}
      >
        <div
          className={cn(
            fieldTriggerClass,
            "pointer-events-none absolute inset-0",
            error && "border-destructive/50"
          )}
          aria-hidden="true"
        >
          <span className={value ? valueClass : cn(placeholderClass, "ctrl-field-hint")}>
            {value ? formatDateLabel(value) : "dd/mm/yyyy"}
          </span>
          <CalendarIcon className="ml-auto h-4 w-4 shrink-0 text-muted-foreground" />
        </div>
        <input
          id={id}
          type="date"
          value={value}
          min={min}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
          onClick={(event) => {
            if (!disabled) {
              try {
                event.currentTarget.showPicker();
              } catch (e) {}
            }
          }}
          className={cn(
            "absolute inset-0 h-full w-full cursor-pointer opacity-0",
            "[color-scheme:light] dark:[color-scheme:dark]"
          )}
        />
      </div>
      </div>
      {error ? <p className="text-[0.9375rem] font-medium text-destructive">{error}</p> : null}
    </div>
  );
}

type OptionalTimeFieldProps = {
  id?: string;
  label?: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  disabled?: boolean;
  step?: number;
};

function NativeTimeField({
  id,
  value,
  onChange,
  error,
  disabled = false,
  step = 900,
}: Omit<OptionalTimeFieldProps, "label">) {
  const displayValue = normalizeTimeValue(value);

  return (
    <div
      className={cn(
        "group ctrl-field-box relative h-10 w-full [@media(pointer:coarse)]:h-11",
        disabled && "cursor-not-allowed opacity-50"
      )}
      data-empty={displayValue ? undefined : ""}
    >
      <div
        className={cn(
          fieldTriggerClass,
          "pointer-events-none absolute inset-0",
          error && "border-destructive/50"
        )}
        aria-hidden="true"
      >
        <span className={displayValue ? valueClass : cn(placeholderClass, "ctrl-field-hint")}>
          {displayValue || "--:--"}
        </span>
        <Clock3 className="ml-auto h-4 w-4 shrink-0 text-muted-foreground" />
      </div>
      <input
        id={id}
        type="time"
        value={displayValue}
        step={step}
        disabled={disabled}
        onChange={(event) => onChange(normalizeTimeValue(event.target.value))}
        onClick={(event) => {
          if (!disabled) {
            try {
              event.currentTarget.showPicker();
            } catch (e) {}
          }
        }}
        className={cn(
          "absolute inset-0 h-full w-full cursor-pointer opacity-0",
          "[color-scheme:light] dark:[color-scheme:dark]"
        )}
      />
    </div>
  );
}

function SelectTimeField({
  id,
  value,
  onChange,
  error,
  disabled = false,
}: Omit<OptionalTimeFieldProps, "label" | "step">) {
  const [hour, setHour] = useState("");
  const [minute, setMinute] = useState("");

  useEffect(() => {
    if (!value) {
      setHour("");
      setMinute("");
      return;
    }
    const [nextHour = "", nextMinute = ""] = normalizeTimeValue(value).split(":");
    setHour(nextHour);
    setMinute(nextMinute);
  }, [value]);

  const commitTime = (nextHour: string, nextMinute: string) => {
    if (nextHour && nextMinute) {
      onChange(`${nextHour}:${nextMinute}`);
      return;
    }
    onChange("");
  };

  return (
    <div
      className={cn(
        fieldTriggerClass,
        "group ctrl-field-box px-2.5",
        error && "border-destructive/50",
        disabled && "cursor-not-allowed opacity-50"
      )}
    >
      <div className="flex flex-1 items-center gap-1.5">
        <Select
          value={hour || undefined}
          onValueChange={(nextHour) => {
            setHour(nextHour);
            commitTime(nextHour, minute);
          }}
          disabled={disabled}
        >
          <SelectTrigger
            id={id}
            className={cn(portalInputClass, "h-8 flex-1 border-0 bg-transparent px-1 text-xs shadow-none focus:ring-primary/50")}
          >
            <SelectValue placeholder="--" />
          </SelectTrigger>
          <SelectContent className="z-[200] max-h-56">
            {HOUR_OPTIONS.map((option) => (
              <SelectItem key={option} value={option}>
                {option}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <span className={value ? valueClass : placeholderClass}>:</span>
        <Select
          value={minute || undefined}
          onValueChange={(nextMinute) => {
            setMinute(nextMinute);
            commitTime(hour, nextMinute);
          }}
          disabled={disabled}
        >
          <SelectTrigger className={cn(portalInputClass, "h-8 flex-1 border-0 bg-transparent px-1 text-xs shadow-none focus:ring-primary/50")}>
            <SelectValue placeholder="--" />
          </SelectTrigger>
          <SelectContent className="z-[200] max-h-56">
            {MINUTE_OPTIONS.map((option) => (
              <SelectItem key={option} value={option}>
                {option}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <Clock3 className="h-4 w-4 shrink-0 text-muted-foreground" />
    </div>
  );
}

export function OptionalTimeField({
  id,
  label,
  value,
  onChange,
  error,
  disabled = false,
  step = 900,
}: OptionalTimeFieldProps) {
  const [useSelectPicker, setUseSelectPicker] = useState(true);

  useEffect(() => {
    setUseSelectPicker(prefersSelectTimePicker());
  }, []);

  return (
    <div className="space-y-2">
      <div className="ctrl-field space-y-2">
      {label ? (
        <Label htmlFor={id} className={"text-[1rem] font-semibold text-foreground"}>
          {label}
        </Label>
      ) : null}
      {useSelectPicker ? (
        <SelectTimeField
          id={id}
          value={value}
          onChange={onChange}
          error={error}
          disabled={disabled}
        />
      ) : (
        <NativeTimeField
          id={id}
          value={value}
          onChange={onChange}
          error={error}
          disabled={disabled}
          step={step}
        />
      )}
      </div>
      {error ? <p className="text-[0.9375rem] font-medium text-destructive">{error}</p> : null}
    </div>
  );
}

type OptionalDateTimeFieldsProps = {
  dateId?: string;
  timeId?: string;
  dateLabel?: string;
  timeLabel?: string;
  dateValue: string;
  timeValue: string;
  onDateChange: (value: string) => void;
  onTimeChange: (value: string) => void;
  dateError?: string;
  timeError?: string;
  disabled?: boolean;
  minDate?: string;
};

export function OptionalDateTimeFields({
  dateId,
  timeId,
  dateLabel = "Date *",
  timeLabel = "Time *",
  dateValue,
  timeValue,
  onDateChange,
  onTimeChange,
  dateError,
  timeError,
  disabled = false,
  minDate,
}: OptionalDateTimeFieldsProps) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <OptionalDateField
        id={dateId}
        label={dateLabel}
        value={dateValue}
        onChange={onDateChange}
        error={dateError}
        disabled={disabled}
        min={minDate}
      />
      <OptionalTimeField
        id={timeId}
        label={timeLabel}
        value={timeValue}
        onChange={onTimeChange}
        error={timeError}
        disabled={disabled}
      />
    </div>
  );
}

import { portalInputClass } from "@/components/dashboard/portal/portal-ui";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/** The number to call them on for a phone interview. */
export function PhoneField({
  id,
  value,
  disabled,
  onChange,
}: {
  id: string;
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <div className="max-w-xs">
      <Label htmlFor={id}>Your phone number</Label>
      <Input
        id={id}
        type="tel"
        autoComplete="tel"
        maxLength={24}
        value={value}
        disabled={disabled}
        aria-describedby={`${id}-help`}
        onChange={(event) => onChange(event.target.value)}
        className={cn(portalInputClass, "mt-1.5 h-11 text-base")}
      />
      <p id={`${id}-help`} className="mt-1.5 text-muted-foreground">
        They&apos;ll call you on this.
      </p>
    </div>
  );
}

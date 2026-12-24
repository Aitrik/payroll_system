import { Eye, EyeOff } from "lucide-react";
import { useState, type ComponentProps, type ReactNode } from "react";
import type { Control, FieldPath, FieldValues } from "react-hook-form";
import { cn } from "@/shared/utils/cn";
import { FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "./ui/form";
import { Input } from "./ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Switch } from "./ui/switch";
import { Textarea } from "./ui/textarea";

// Radix does not allow an empty value in the list.
const NONE = "__none__";

interface BaseProps<T extends FieldValues, TOutput> {
  control: Control<T, unknown, TOutput>;
  name: FieldPath<T>;
  label: string;
  hint?: ReactNode;
  /** Adds the "optional" note; every other field is required. */
  optional?: boolean;
  className?: string;
}

function Label({ label, optional }: { label: string; optional?: boolean }) {
  return (
    <FormLabel>
      {label}
      {optional && <span className="text-muted-foreground font-normal">(optional)</span>}
    </FormLabel>
  );
}

type TextFieldProps<T extends FieldValues, TOutput> = BaseProps<T, TOutput> &
  Omit<ComponentProps<typeof Input>, "name" | "className"> & {
    /** Text inside the box, before or after the value, such as ₹ or %. */
    prefix?: string;
    suffix?: string;
  };

export function TextField<T extends FieldValues, TOutput>({
  control,
  name,
  label,
  hint,
  optional,
  className,
  prefix,
  suffix,
  ...input
}: TextFieldProps<T, TOutput>) {
  return (
    <FormField
      control={control as unknown as Control<T>}
      name={name}
      render={({ field }) => (
        <FormItem className={cn("content-start", className)}>
          <Label label={label} optional={optional} />
          <div className="relative">
            {prefix && <Affix side="left">{prefix}</Affix>}
            <FormControl>
              <Input {...input} {...field} value={field.value ?? ""} className={cn(prefix && "pl-7", suffix && "pr-8")} />
            </FormControl>
            {suffix && <Affix side="right">{suffix}</Affix>}
          </div>
          {hint && <FormDescription className="text-[13px]">{hint}</FormDescription>}
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

export function TextAreaField<T extends FieldValues, TOutput>({ control, name, label, hint, optional, className }: BaseProps<T, TOutput>) {
  return (
    <FormField
      control={control as unknown as Control<T>}
      name={name}
      render={({ field }) => (
        <FormItem className={cn("content-start", className)}>
          <Label label={label} optional={optional} />
          <FormControl>
            <Textarea {...field} value={field.value ?? ""} />
          </FormControl>
          {hint && <FormDescription className="text-[13px]">{hint}</FormDescription>}
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

function Affix({ side, children }: { side: "left" | "right"; children: string }) {
  return (
    <span
      aria-hidden
      className={cn("text-muted-foreground absolute top-1/2 -translate-y-1/2 text-sm", side === "left" ? "left-3" : "right-3")}
    >
      {children}
    </span>
  );
}

export function PasswordField<T extends FieldValues, TOutput>({
  control,
  name,
  label,
  hint,
  className,
  autoComplete,
}: BaseProps<T, TOutput> & { autoComplete: "current-password" | "new-password" }) {
  const [visible, setVisible] = useState(false);
  return (
    <FormField
      control={control as unknown as Control<T>}
      name={name}
      render={({ field }) => (
        <FormItem className={cn("content-start", className)}>
          <Label label={label} />
          <div className="relative">
            <FormControl>
              <Input {...field} type={visible ? "text" : "password"} autoComplete={autoComplete} className="pr-10" />
            </FormControl>
            <button
              type="button"
              onClick={() => setVisible((v) => !v)}
              aria-label={visible ? "Hide password" : "Show password"}
              className="text-muted-foreground hover:text-foreground focus-visible:ring-ring absolute inset-y-0 right-0 flex w-10 cursor-pointer items-center justify-center rounded-r-md outline-none focus-visible:ring-2"
            >
              {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
          {hint && <FormDescription className="text-[13px]">{hint}</FormDescription>}
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

export function SelectField<T extends FieldValues, TOutput>({
  control,
  name,
  label,
  hint,
  optional,
  className,
  options,
  placeholder = "Select",
  disabled,
  noneLabel,
  onChoose,
}: BaseProps<T, TOutput> & {
  options: readonly { value: string; label: string }[];
  placeholder?: string;
  disabled?: boolean;
  /** Adds a first choice that clears the field. */
  noneLabel?: string;
  /** Called after a choice, to fill in related fields. */
  onChoose?: (value: string) => void;
}) {
  return (
    <FormField
      control={control as unknown as Control<T>}
      name={name}
      render={({ field }) => (
        <FormItem className={cn("content-start", className)}>
          <Label label={label} optional={optional} />
          <Select
            value={field.value ?? ""}
            onValueChange={(value) => {
              // Radix reports an empty value when its options change; that isn't a choice.
              if (!value) return;
              const chosen = value === NONE ? "" : value;
              field.onChange(chosen);
              onChoose?.(chosen);
            }}
            disabled={disabled}
          >
            <FormControl>
              <SelectTrigger className="w-full" ref={field.ref} onBlur={field.onBlur}>
                <SelectValue placeholder={placeholder} />
              </SelectTrigger>
            </FormControl>
            <SelectContent>
              {noneLabel && <SelectItem value={NONE}>{noneLabel}</SelectItem>}
              {options.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {hint && <FormDescription className="text-[13px]">{hint}</FormDescription>}
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

export function SwitchField<T extends FieldValues, TOutput>({ control, name, label, hint, className }: BaseProps<T, TOutput>) {
  return (
    <FormField
      control={control as unknown as Control<T>}
      name={name}
      render={({ field }) => (
        <FormItem className={cn("flex items-center justify-between gap-4 rounded-lg border p-3", className)}>
          <div className="space-y-0.5">
            <Label label={label} />
            {hint && <FormDescription className="text-[13px]">{hint}</FormDescription>}
          </div>
          <FormControl>
            <Switch checked={field.value} onCheckedChange={field.onChange} />
          </FormControl>
        </FormItem>
      )}
    />
  );
}

export function FormSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="border-t pt-5 first:border-t-0 first:pt-0">
      <legend className="float-left mb-4 w-full text-sm font-semibold">{title}</legend>
      <div className="clear-both grid gap-4 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}

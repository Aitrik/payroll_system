import { ImagePlus } from "lucide-react";
import { useId, useRef, useState, type ReactNode } from "react";
import { CompanyLogo } from "@/shared/components/logo";
import { Button } from "@/shared/components/ui/button";
import { LOGO_TYPES, readLogo } from "@/shared/utils/logo-file";

interface LogoPickerProps {
  value: string | null;
  onChange: (logo: string | null) => void;
  label?: ReactNode;
  disabled?: boolean;
}

/** Picks a picture and hands back a small PNG. */
export function LogoPicker({ value, onChange, label, disabled }: LogoPickerProps) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);

  async function pick(file: File | undefined) {
    if (!file) return;
    setError(null);
    try {
      onChange(await readLogo(file));
    } catch (reason) {
      setError((reason as Error).message);
    }
  }

  return (
    <div className="grid gap-2">
      {label && (
        <span id={`${id}-label`} className="text-sm font-medium">
          {label}
        </span>
      )}
      <div className="flex items-center gap-3">
        <div className="bg-card flex h-12 w-24 shrink-0 items-center justify-center rounded-lg border p-1.5">
          {value ? (
            <CompanyLogo src={value} alt="Your logo" className="h-full w-auto max-w-full" />
          ) : (
            <ImagePlus className="text-muted-foreground size-5" aria-hidden />
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" disabled={disabled} aria-describedby={`${id}-hint`} onClick={() => input.current?.click()}>
            {value ? "Change logo" : "Upload logo"}
          </Button>
          {value && (
            <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={() => onChange(null)}>
              Remove
            </Button>
          )}
        </div>
        <input
          ref={input}
          type="file"
          accept={LOGO_TYPES.join(",")}
          className="hidden"
          tabIndex={-1}
          aria-hidden
          onChange={(event) => {
            void pick(event.target.files?.[0]);
            event.target.value = ""; // So the same file can be picked again.
          }}
        />
      </div>
      <p id={`${id}-hint`} className="text-muted-foreground text-[13px]">
        PNG, JPG or WebP. It shows in the menu and on payslips.
      </p>
      {error && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}
    </div>
  );
}

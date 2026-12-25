import type { ReactNode } from "react";
import type { FieldValues, UseFormReturn } from "react-hook-form";
import { cn } from "@/shared/utils/cn";
import { FormError } from "./form-error";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "./ui/dialog";
import { Form } from "./ui/form";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "./ui/sheet";

interface FormDialogProps<TInput extends FieldValues, TOutput> {
  /** "sheet" slides in from the right, for longer forms. */
  as?: "dialog" | "sheet";
  title: string;
  description: string;
  form: UseFormReturn<TInput, unknown, TOutput>;
  onSubmit: (values: TOutput) => void;
  submitLabel: string;
  /** While there is nothing to submit yet. */
  submitDisabled?: boolean;
  pending: boolean;
  error?: unknown;
  onClose: () => void;
  children: ReactNode;
}

/** A form in a dialog or side sheet. Render it while open; it starts fresh each time. */
export function FormDialog<TInput extends FieldValues, TOutput>({
  as = "dialog",
  title,
  description,
  form,
  onSubmit,
  submitLabel,
  submitDisabled,
  pending,
  error,
  onClose,
  children,
}: FormDialogProps<TInput, TOutput>) {
  const sheet = as === "sheet";
  const { isDirty } = form.formState;

  const body = (
    <Form {...form}>
      <form
        noValidate
        onSubmit={(event) => {
          // A dialog opened from another form must not submit that form too.
          event.stopPropagation();
          void form.handleSubmit(onSubmit)(event);
        }}
        className={cn("flex min-h-0 flex-col", sheet ? "flex-1" : "max-h-[calc(100dvh-10rem)]")}
      >
        <div className={cn("-mx-1 min-h-0 flex-1 space-y-5 overflow-y-auto px-1 pb-1", sheet && "mx-0 px-5 pb-5")}>
          <FormError error={error} />
          {children}
        </div>
        <div className={cn("flex justify-end gap-2 pt-5", sheet && "border-t px-5 py-4")}>
          <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" loading={pending} disabled={submitDisabled}>
            {submitLabel}
          </Button>
        </div>
      </form>
    </Form>
  );

  const rootProps = { open: true, onOpenChange: (open: boolean) => !open && !pending && onClose() };
  // A stray click outside must not throw away what was typed.
  const keepEdits = (event: Event) => isDirty && event.preventDefault();

  if (sheet) {
    return (
      <Sheet {...rootProps}>
        <SheetContent className="w-full gap-0 sm:max-w-xl" onInteractOutside={keepEdits}>
          <SheetHeader className="px-5 pt-5">
            <SheetTitle className="text-lg">{title}</SheetTitle>
            <SheetDescription>{description}</SheetDescription>
          </SheetHeader>
          {body}
        </SheetContent>
      </Sheet>
    );
  }
  return (
    <Dialog {...rootProps}>
      <DialogContent onInteractOutside={keepEdits}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {body}
      </DialogContent>
    </Dialog>
  );
}

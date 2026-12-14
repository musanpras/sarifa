"use client";

import { createContext, useActionState, useContext, useEffect, useId, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { toast } from "sonner";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { FormState } from "@/modules/admin/action-utils";

type Action = (state: FormState, form: FormData) => Promise<FormState>;

const StateCtx = createContext<FormState>(null);

/**
 * Form bound to an admin Server Action. Shows the result as a toast,
 * exposes field errors to <Field>, and can reset itself after success.
 */
export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess = false,
  onSuccess,
  id,
}: {
  action: Action;
  children: React.ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
  onSuccess?: (state: FormState) => void;
  id?: string;
}) {
  const [state, formAction] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!state) return;
    if (state.ok) {
      if (state.message) toast.success(state.message);
      if (resetOnSuccess) ref.current?.reset();
      onSuccess?.(state);
    } else {
      toast.error(state.message ?? "Gagal menyimpan.");
    }
    // Only react to a new result object.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  return (
    <StateCtx.Provider value={state}>
      <form ref={ref} id={id} action={formAction} className={className} noValidate>
        {children}
      </form>
    </StateCtx.Provider>
  );
}

export function useFormState() {
  return useContext(StateCtx);
}

export function Field({
  label,
  name,
  id,
  hint,
  children,
  className,
  hideLabel,
}: {
  label: string;
  name: string;
  id?: string;
  hint?: string;
  children: React.ReactNode;
  className?: string;
  hideLabel?: boolean;
}) {
  const state = useContext(StateCtx);
  const error = state && !state.ok ? state.errors?.[name] : undefined;
  return (
    <div className={cn("space-y-1.5", className)} data-invalid={error ? "" : undefined}>
      <label htmlFor={id ?? name} className={hideLabel ? "sr-only" : "block text-sm font-semibold"}>
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${name}-error`} className="text-sm text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

export function SubmitButton({
  children,
  variant,
  className,
  size,
}: {
  children: React.ReactNode;
  variant?: React.ComponentProps<typeof Button>["variant"];
  className?: string;
  size?: React.ComponentProps<typeof Button>["size"];
}) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant={variant} size={size} disabled={pending} className={className}>
      {pending ? "Menyimpan…" : children}
    </Button>
  );
}

/** One-button form for a destructive or important action, with a confirmation step. */
export function ConfirmAction({
  action,
  label,
  title,
  description,
  confirmLabel,
  variant = "outline",
  size,
  className,
  fields,
  children,
}: {
  action: Action;
  label: string;
  title: string;
  description: string;
  confirmLabel: string;
  variant?: React.ComponentProps<typeof Button>["variant"];
  size?: React.ComponentProps<typeof Button>["size"];
  className?: string;
  fields?: Record<string, string>;
  /** rendered inside the form, e.g. <SecretNotice /> */
  children?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const formId = useId();
  return (
    <ActionForm action={action} className={className} id={formId}>
      {Object.entries(fields ?? {}).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <Button type="button" variant={variant} size={size} onClick={() => setOpen(true)}>
        {label}
      </Button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{title}</AlertDialogTitle>
            <AlertDialogDescription>{description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            {/* The dialog is portaled outside the form, so submit via the form attribute. */}
            <Button type="submit" form={formId} onClick={() => setOpen(false)}>
              {confirmLabel}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {children}
    </ActionForm>
  );
}

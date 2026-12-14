import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
import { Slot } from "radix-ui";

// Sizes keep a 44px minimum touch target on the default and icon sizes (R-03).
const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-transparent text-sm font-semibold whitespace-nowrap transition-colors outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/30 disabled:pointer-events-auto disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-[color-mix(in_oklch,var(--primary),black_14%)] active:bg-[color-mix(in_oklch,var(--primary),black_22%)]",
        outline: "border-input bg-card text-foreground hover:bg-muted active:bg-paper-deep",
        secondary: "bg-secondary text-secondary-foreground hover:bg-[color-mix(in_oklch,var(--secondary),black_6%)] active:bg-[color-mix(in_oklch,var(--secondary),black_10%)]",
        ghost: "text-foreground hover:bg-muted active:bg-paper-deep",
        destructive: "border-destructive/30 bg-card text-destructive hover:bg-cabai-soft active:bg-[color-mix(in_oklch,var(--cabai-soft),black_6%)]",
        ink: "bg-foreground text-background hover:bg-[color-mix(in_oklch,var(--foreground),white_14%)]",
        link: "h-auto px-0 text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-11 px-4",
        sm: "h-10 px-3",
        lg: "h-12 px-5 text-base",
        icon: "size-11",
        "icon-sm": "size-10",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

function Button({ className, variant = "default", size = "default", asChild = false, ...props }: React.ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "button";
  return <Comp data-slot="button" data-variant={variant} data-size={size} className={cn(buttonVariants({ variant, size, className }))} {...props} />;
}

export { Button, buttonVariants };

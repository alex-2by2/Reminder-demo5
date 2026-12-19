import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../lib/utils";

const buttonStyles = cva(
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold transition-[transform,background,color,box-shadow] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 focus-visible:ring-offset-transparent disabled:pointer-events-none disabled:opacity-50 active:scale-[.97]",
  {
    variants: {
      variant: {
        primary: "bg-violet-600 text-white shadow-[0_10px_24px_rgba(112,82,194,.25)] hover:bg-violet-700",
        success: "bg-emerald-600 text-white shadow-[0_10px_24px_rgba(16,155,103,.2)] hover:bg-emerald-700",
        glass: "glass-control text-[var(--text-primary)] hover:bg-[var(--surface-strong)]",
        ghost: "text-[var(--text-secondary)] hover:bg-[var(--surface-soft)] hover:text-[var(--text-primary)]",
        outline: "glass-control text-[var(--text-primary)]",
        danger: "bg-rose-500 text-white hover:bg-rose-600",
      },
      size: {
        default: "px-4",
        sm: "min-h-9 rounded-xl px-3 text-xs",
        icon: "size-11 min-h-11 rounded-2xl p-0",
      },
    },
    defaultVariants: { variant: "primary", size: "default" },
  },
);

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonStyles> {
  asChild?: boolean;
}
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, type, ...props }, ref) => {
    const Component = asChild ? Slot : "button";
    return <Component ref={ref} {...(!asChild ? { type: type ?? "button" } : {})} className={cn(buttonStyles({ variant, size }), className)} {...props} />;
  },
);
Button.displayName = "Button";

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <section className={cn("glass-card", className)} {...props} />;
}

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => <input ref={ref} className={cn("glass-input", className)} {...props} />,
);
Input.displayName = "Input";

export function FieldLabel({ children, ...props }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className="field-label" {...props}>{children}</label>;
}
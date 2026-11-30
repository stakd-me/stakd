import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

// Soft Console: `default` is the ink-filled primary (white on dark). `accent`
// (lime) is reserved for the single action a screen exists to start — never
// two in one region. `destructive` is outline-only, because a filled red
// block is what a person clicks by reflex.
const buttonVariantsBase = cva(
  cn(
    "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-md border border-transparent font-semibold",
    "transition-colors duration-[120ms] ease-out",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
    "focus-visible:ring-offset-2 focus-visible:ring-offset-bg-page",
    "disabled:pointer-events-none disabled:border-border-subtle disabled:bg-bg-input disabled:text-text-dim",
    // Touch targets reach control-lg (44px) on phones, whatever the size.
    "max-md:min-h-control-lg"
  ),
  {
    variants: {
      variant: {
        default: "bg-ink text-text-inverse hover:bg-ink/90",
        accent: "bg-accent text-accent-ink hover:bg-accent/90",
        outline: "border-border bg-bg-card text-text-primary hover:bg-bg-hover",
        ghost: "bg-transparent text-text-secondary hover:bg-bg-hover hover:text-text-primary",
        destructive:
          "border-status-negative bg-transparent text-status-negative hover:bg-status-negative-soft",
      },
      size: {
        default: "h-control-md px-4 text-body",
        sm: "h-control-sm px-3 text-caption",
        lg: "h-control-lg px-5 text-body",
        icon: "h-control-md w-control-md px-0 max-md:min-w-control-lg",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  }
);

/**
 * cva concatenates, so the base `border-transparent` and a variant's
 * `border-border` both land in the class list and CSS order decides. Button
 * ran the result through cn(), but every `<Link className={buttonVariants()}>`
 * did not, and outline links lost their border. Merging here fixes both.
 */
const buttonVariants = (props?: Parameters<typeof buttonVariantsBase>[0]) =>
  cn(buttonVariantsBase(props));

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariantsBase> {}

const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => {
    return (
      <button
        className={cn(buttonVariants({ variant, size }), className)}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";

export { Button, buttonVariants };

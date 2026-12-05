import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

export const buttonVariants = cva(
  "motion-button inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        default: "bg-primary text-white hover:bg-[#232624]",
        inverse: "bg-surface text-foreground hover:bg-accent-soft focus-visible:ring-surface focus-visible:ring-offset-surface-dark",
        secondary: "bg-accent-soft text-foreground hover:bg-accent-soft/80",
        outline: "border border-border bg-surface hover:bg-accent-soft text-foreground",
        ghost: "hover:bg-accent-soft hover:text-foreground text-text-secondary",
        link: "text-foreground underline-offset-4 hover:underline",
        dark: "bg-surface-dark text-white hover:bg-surface-dark-card border border-white/10 shadow-xs",
      },
      size: {
        default: "h-9 px-4 py-2",
        sm: "h-9 rounded-md px-3.5 text-xs",
        lg: "h-11 rounded-md px-6 text-base",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => {
    return (
      <button
        ref={ref}
        className={cn(buttonVariants({ variant, size }), className)}
        {...props}
      />
    )
  }
)
Button.displayName = "Button"

export { Button }

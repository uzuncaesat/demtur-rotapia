import * as React from "react";
import { cn } from "@/lib/utils";

export type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement>;

const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, ...props }, ref) => {
    return (
      <textarea
        className={cn(
          "flex min-h-[80px] w-full rounded-xl border border-white/10 bg-white/[0.04] backdrop-blur-sm transition-[box-shadow,border-color,background-color] duration-150 hover:border-white/15 px-3.5 py-2.5 text-sm",
          "placeholder:text-muted-foreground/60",
          "focus-visible:outline-none focus-visible:border-orange-500/60 focus-visible:ring-2 focus-visible:ring-orange-500/20",
          "disabled:cursor-not-allowed disabled:opacity-50",
          className
        )}
        ref={ref}
        {...props}
      />
    );
  }
);
Textarea.displayName = "Textarea";

export { Textarea };

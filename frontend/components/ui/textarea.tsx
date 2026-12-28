import * as React from "react";
import { cn } from "@/lib/utils";

const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, rows = 2, ...props }, ref) => (
    <textarea
      rows={rows}
      className={cn(
        "flex w-full resize-y rounded-lg border border-line bg-surface px-3 py-2 text-sm outline-none",
        "focus-visible:border-primary disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      ref={ref}
      {...props}
    />
  )
);
Textarea.displayName = "Textarea";

export { Textarea };

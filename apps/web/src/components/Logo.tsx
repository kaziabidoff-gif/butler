import { cn } from "../lib/utils";

export function Logo({ className }: { className?: string }) {
  return <img src="/favicon.svg" alt="" aria-hidden className={cn("h-7 w-7", className)} />;
}

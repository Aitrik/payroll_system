import { CircleAlert, Inbox, LoaderCircle, Lock, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { toApiError } from "@/shared/api";
import { cn } from "@/shared/utils/cn";
import { Button } from "./ui/button";

interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: LucideIcon;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({ title, description, icon: Icon = Inbox, action, className }: EmptyStateProps) {
  return (
    <div className={cn("flex flex-col items-center justify-center px-4 py-12 text-center", className)}>
      <span className="bg-muted mb-3 flex size-10 items-center justify-center rounded-lg border">
        <Icon className="text-muted-foreground size-5" aria-hidden />
      </span>
      <p className="text-sm font-medium">{title}</p>
      {description && <p className="text-muted-foreground mt-1 max-w-sm text-sm">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const { status, message } = toApiError(error);
  const forbidden = status === 403;
  return (
    <EmptyState
      icon={forbidden ? Lock : CircleAlert}
      title={forbidden ? "You don't have access to this" : "This couldn't be loaded"}
      description={forbidden ? "Ask your company admin if you need it." : message}
      action={
        !forbidden && onRetry ? (
          <Button variant="outline" size="sm" onClick={onRetry}>
            Try again
          </Button>
        ) : undefined
      }
    />
  );
}

export function PageLoader({ className }: { className?: string }) {
  return (
    <div role="status" className={cn("flex min-h-60 items-center justify-center", className)}>
      <LoaderCircle className="text-muted-foreground size-5 animate-spin" aria-hidden />
      <span className="sr-only">Loading</span>
    </div>
  );
}

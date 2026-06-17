"use client";

import { Breadcrumb } from "@/components/refine-ui/layout/breadcrumb";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import { useResourceParams, useUserFriendlyName } from "@refinedev/core";
import type { PropsWithChildren } from "react";

type PageHeaderProps = PropsWithChildren<{
  title?: string;
  description?: string;
  actions?: React.ReactNode;
  className?: string;
}>;

export function PageHeader({
  title,
  description,
  actions,
  className,
}: PageHeaderProps) {
  const getUserFriendlyName = useUserFriendlyName();
  const { resource, identifier } = useResourceParams();

  const resourceName = identifier ?? resource?.name;
  const heading =
    title ??
    getUserFriendlyName(resource?.meta?.label ?? resourceName, "plural");

  return (
    <div className={cn("flex flex-col gap-4", className)}>
      <div className="flex items-center relative gap-2">
        <div className="bg-background z-[2] pr-4">
          <Breadcrumb />
        </div>
        <Separator className="absolute left-0 right-0 z-[1]" />
      </div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-3xl font-semibold tracking-tight text-foreground">
            {heading}
          </h1>
          {description ? (
            <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
              {description}
            </p>
          ) : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </div>
  );
}

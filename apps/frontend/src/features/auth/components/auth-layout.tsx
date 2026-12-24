import { useEffect, type ReactNode } from "react";
import { Logo, tabTitle } from "@/shared/components/logo";
import { BrandPanel } from "./brand-panel";

interface AuthLayoutProps {
  title: string;
  description: string;
  children: ReactNode;
  footer: ReactNode;
}

/** The pages before the app itself: a form, with the brand panel beside it on wide screens. */
export function AuthLayout({ title, description, children, footer }: AuthLayoutProps) {
  useEffect(() => {
    document.title = tabTitle(title);
  }, [title]);

  return (
    <div className="bg-background grid min-h-dvh lg:grid-cols-[6fr_5fr]">
      <BrandPanel />
      <main className="flex flex-col px-5 py-8 sm:items-center sm:justify-center sm:px-10">
        <div className="w-full sm:max-w-md">
          <div className="mb-10 flex items-center gap-2.5 lg:hidden">
            <Logo large />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="text-muted-foreground mt-1.5 mb-7 text-sm">{description}</p>
          {children}
          <p className="text-muted-foreground mt-7 text-sm">{footer}</p>
        </div>
      </main>
    </div>
  );
}

import { useEffect, type ReactNode } from "react";
import { Logo, tabTitle } from "@/shared/components/logo";

interface AuthLayoutProps {
  title: string;
  description: string;
  children: ReactNode;
  footer: ReactNode;
}

export function AuthLayout({ title, description, children, footer }: AuthLayoutProps) {
  useEffect(() => {
    document.title = tabTitle(title);
  }, [title]);

  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center justify-center gap-2.5">
          <Logo large />
        </div>
        <div className="bg-card rounded-2xl border p-6 shadow-sm sm:p-8">
          <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
          <p className="text-muted-foreground mt-1 mb-6 text-sm">{description}</p>
          {children}
        </div>
        <p className="text-muted-foreground mt-5 text-center text-sm">{footer}</p>
      </div>
    </main>
  );
}

import { ChevronRight } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { Link } from "react-router";
import { tabTitle } from "./logo";

interface PageProps {
  title: string;
  description?: string;
  /** Pages above this one, for the breadcrumb. */
  parents?: { label: string; to: string }[];
  actions?: ReactNode;
  children: ReactNode;
}

/** The frame of every page: breadcrumb bar, heading, actions, content. */
export function Page({ title, description, parents = [], actions, children }: PageProps) {
  useEffect(() => {
    document.title = tabTitle(title);
  }, [title]);

  return (
    <>
      {parents.length > 0 && (
        <nav aria-label="Breadcrumb" className="mb-3 flex items-center gap-1.5 text-[13px]">
          {parents.map((parent) => (
            <span key={parent.to} className="text-muted-foreground flex items-center gap-1.5">
              <Link to={parent.to} className="hover:text-foreground">
                {parent.label}
              </Link>
              <ChevronRight className="size-3.5" aria-hidden />
            </span>
          ))}
          <span aria-current="page">{title}</span>
        </nav>
      )}
      <header className="mb-5 flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
          {description && <p className="text-muted-foreground mt-1 text-sm">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </header>
      <div className="space-y-4">{children}</div>
    </>
  );
}

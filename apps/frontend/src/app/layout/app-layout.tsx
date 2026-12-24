import { Menu } from "lucide-react";
import { useState } from "react";
import { Outlet } from "react-router";
import { Button } from "@/shared/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/shared/components/ui/sheet";
import { cn } from "@/shared/utils/cn";
import { useUiStore } from "@/store/ui.store";
import { Brand, Sidebar } from "./sidebar";

export function AppLayout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const collapsed = useUiStore((s) => s.sidebarCollapsed);

  return (
    <div className="flex h-dvh flex-col lg:flex-row">
      <a
        href="#main"
        className="bg-primary text-primary-foreground sr-only z-50 rounded-md px-3 py-2 text-sm focus:not-sr-only focus:absolute focus:top-2 focus:left-2"
      >
        Skip to content
      </a>

      <aside className={cn("hidden shrink-0 lg:block", collapsed ? "w-17" : "w-60")}>
        <Sidebar collapsed={collapsed} />
      </aside>

      <div className="flex items-center gap-2 px-3 py-2 lg:hidden">
        <Button variant="ghost" size="icon" aria-label="Open menu" onClick={() => setMenuOpen(true)}>
          <Menu />
        </Button>
        <Brand />
      </div>
      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side="left" className="bg-canvas w-64 gap-0">
          <SheetTitle className="sr-only">Menu</SheetTitle>
          <SheetDescription className="sr-only">Pages and account</SheetDescription>
          <Sidebar collapsed={false} onNavigate={() => setMenuOpen(false)} />
        </SheetContent>
      </Sheet>

      <main
        id="main"
        tabIndex={-1}
        className="bg-background relative min-h-0 min-w-0 flex-1 overflow-y-auto border-t outline-none lg:my-2 lg:mr-2 lg:rounded-xl lg:border lg:shadow-xs"
      >
        <div className="mx-auto max-w-350 p-4 sm:p-6">
          <Outlet />
        </div>
      </main>
    </div>
  );
}

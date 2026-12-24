import { LogOut, PanelLeft } from "lucide-react";
import { Logo } from "@/shared/components/logo";
import { Link, NavLink } from "react-router";
import { NAVIGATION, type NavItem } from "@/config/navigation";
import { ROLE_LABELS, type Role } from "@/config/permissions";
import { ROUTE_PERMISSIONS, ROUTES } from "@/config/routes";
import { useCan, useCurrentUser, useLogout } from "@/features/auth";
import { Person } from "@/shared/components/person";
import { Avatar, AvatarFallback } from "@/shared/components/ui/avatar";
import { Button } from "@/shared/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/shared/components/ui/tooltip";
import { cn } from "@/shared/utils/cn";
import { initials } from "@/shared/utils/format";
import { useUiStore } from "@/store/ui.store";

export function Brand({ fullWidth }: { fullWidth?: boolean }) {
  const { companyName, companyLogo } = useCurrentUser();
  return (
    <Link to={ROUTES.dashboard} className={cn("flex min-w-0 items-center gap-2.5", fullWidth && companyLogo && "w-full")}>
      <Logo name={companyName} src={companyLogo} fullWidth={fullWidth} />
    </Link>
  );
}

interface SidebarProps {
  collapsed: boolean;
  onNavigate?: () => void;
}

export function Sidebar({ collapsed, onNavigate }: SidebarProps) {
  const can = useCan();
  const hasLogo = !!useCurrentUser().companyLogo && !collapsed;
  const toggle = useUiStore((s) => s.toggleSidebar);
  const allowed = (item: NavItem) => !ROUTE_PERMISSIONS[item.to] || can(ROUTE_PERMISSIONS[item.to]);

  return (
    <div className="group/sidebar flex h-full flex-col px-3 py-4">
      <div
        className={cn(
          "relative mb-5 flex min-h-8 items-center",
          collapsed ? "justify-center" : "justify-between",
          !collapsed && !hasLogo && "pl-1.5",
          hasLogo && "mb-4",
          // Leaves room for the close button of the phone menu.
          hasLogo && onNavigate && "pr-9",
        )}
      >
        {!collapsed && <Brand fullWidth />}
        {!onNavigate && (
          <Button
            variant={hasLogo ? "outline" : "ghost"}
            size="icon-sm"
            onClick={toggle}
            aria-label={collapsed ? "Expand menu" : "Collapse menu"}
            className={cn(
              // Lies on top of the logo, so it stays out of sight until it is needed.
              hasLogo &&
                "absolute top-1 right-1 opacity-0 group-hover/sidebar:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100",
            )}
          >
            <PanelLeft />
          </Button>
        )}
      </div>

      <nav aria-label="Main" className="min-h-0 flex-1 space-y-5 overflow-y-auto [@media(max-height:760px)]:space-y-3 [scrollbar-color:var(--border)_transparent] [scrollbar-width:thin]">
        {NAVIGATION.filter((group) => group.items.some(allowed)).map((group) => (
          <div key={group.title}>
            {!collapsed && <p className="text-muted-foreground mb-1.5 px-2.5 text-xs">{group.title}</p>}
            <ul className="space-y-0.5 [@media(max-height:680px)]:space-y-0">
              {group.items.filter(allowed).map((item) => (
                <li key={item.to}>
                  <SidebarLink item={item} collapsed={collapsed} onNavigate={onNavigate} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      <UserCard collapsed={collapsed} />
    </div>
  );
}

function SidebarLink({ item, collapsed, onNavigate }: { item: NavItem } & SidebarProps) {
  const link = (
    <NavLink
      to={item.to}
      end={item.to === ROUTES.dashboard}
      onClick={onNavigate}
      aria-label={collapsed ? item.label : undefined}
      className={({ isActive }) =>
        cn(
          "focus-visible:ring-ring flex h-9 items-center [@media(max-height:760px)]:h-8 [@media(max-height:680px)]:h-7.5! gap-2.5 rounded-lg border border-transparent px-2.5 text-sm outline-none focus-visible:ring-2",
          collapsed && "justify-center px-0",
          isActive ? "bg-card border-border font-medium shadow-xs" : "text-muted-foreground hover:text-foreground hover:bg-card/60",
        )
      }
    >
      <item.icon className="size-4 shrink-0" aria-hidden />
      {!collapsed && item.label}
    </NavLink>
  );
  if (!collapsed) return link;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{link}</TooltipTrigger>
      <TooltipContent side="right">{item.label}</TooltipContent>
    </Tooltip>
  );
}

function UserCard({ collapsed }: { collapsed: boolean }) {
  const user = useCurrentUser();
  const logout = useLogout();
  const name = `${user.firstName} ${user.lastName}`;

  return (
    <div
      className={cn(
        "bg-card mt-3 flex items-center gap-2 rounded-xl border p-2 shadow-xs",
        collapsed && "flex-col gap-1 p-1.5",
      )}
    >
      {collapsed ? (
        <Avatar className="size-7">
          <AvatarFallback className="text-xs">{initials(name)}</AvatarFallback>
        </Avatar>
      ) : (
        <div className="min-w-0 flex-1">
          <Person name={name} detail={ROLE_LABELS[user.role as Role] ?? user.role} />
        </div>
      )}
      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label="Sign out" loading={logout.isPending} onClick={() => logout.mutate()}>
            <LogOut />
          </Button>
        </TooltipTrigger>
        <TooltipContent side={collapsed ? "right" : "top"}>Sign out</TooltipContent>
      </Tooltip>
    </div>
  );
}

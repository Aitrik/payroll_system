"use client";

import React from "react";
import { cn } from "@/lib/utils";
import { useMenu, useRefineOptions, useLink, type TreeMenuItem } from "@refinedev/core";
import {
  Sidebar as ShadcnSidebar,
  SidebarContent as ShadcnSidebarContent,
  SidebarHeader as ShadcnSidebarHeader,
  SidebarRail as ShadcnSidebarRail,
  SidebarTrigger as ShadcnSidebarTrigger,
  useSidebar as useShadcnSidebar,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
} from "@/components/ui/sidebar";
import { ListIcon } from "lucide-react";

// These are injected as inline styles directly on the sidebar element.
// Inline styles beat :root AND .dark class overrides, so the navy theme
// is always applied regardless of the ThemeProvider's light/dark toggle.
const SIDEBAR_VARS: React.CSSProperties = {
  "--sidebar":                    "#112640 ",
  "--sidebar-foreground":         "#c8daf4",
  "--sidebar-primary":            "#1d6fd6",
  "--sidebar-primary-foreground": "#ffffff",
  "--sidebar-accent":             "#1a2f4e",
  "--sidebar-accent-foreground":  "#e0eeff",
  "--sidebar-border":             "#1e3a5f",
  "--sidebar-ring":               "#1d6fd6",
  // also override generic bg/text so any shadcn internals pick it up
  "backgroundColor":              "#112640 ",
  "color":                        "#c8daf4",
} as React.CSSProperties;

function Sidebar() {
  const { menuItems, selectedKey } = useMenu();
  const Link = useLink();
  const { title } = useRefineOptions();
  const { open } = useShadcnSidebar();

  return (
    <ShadcnSidebar
      collapsible="icon"
      style={SIDEBAR_VARS}
      className={cn(
        "min-h-screen min-w-0 transition-all duration-200",
        "data-[state=collapsed]:w-16 data-[state=expanded]:w-[220px]",
        "border-r border-[#1e3a5f]"
      )}
    >


      {/* ── Header ── */}
      <ShadcnSidebarHeader
        style={{ backgroundColor: "#112640 " }}
        className="flex items-center gap-3 px-4 py-2.5 border-b border-[#1e3a5f]"
      >
        {/* Logo dot */}
        <div
          className="rounded-full flex items-center justify-center flex-shrink-0"
          style={{ width: 34, height: 34, backgroundColor: "#1d6fd6" }}
        >
          <svg width="17" height="17" viewBox="0 0 20 20" fill="none">
            <circle cx="10" cy="10" r="8" stroke="#fff" strokeWidth="1.6" fill="none" />
            <path d="M6 10l2.5 2.5L14 7" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>

        {/* Brand name — hidden when collapsed */}
        {open && (
          <span className="font-semibold text-[15px] tracking-wide whitespace-nowrap" style={{ color: "#e8f0fe" }}>
            {title?.text}
          </span>
        )}
      </ShadcnSidebarHeader>

      {/* ── Nav ── */}
      <ShadcnSidebarContent
        style={{ backgroundColor: "#112640 " }}
        className="px-2 py-3 flex flex-col gap-0.5"
      >
        <SidebarMenu className="flex flex-col gap-2">
          {menuItems.map((item: TreeMenuItem) => {
            const isActive = item.key === selectedKey;

            const btnStyle: React.CSSProperties = isActive
              ? { backgroundColor: "#1d6fd6", color: "#ffffff" }
              : { backgroundColor: "transparent", color: "#c8daf4" };

            const iconStyle: React.CSSProperties = {
              color: isActive ? "#ffffff" : "#7fa8d4",
              width: 18,
              height: 18,
              flexShrink: 0,
              display: "flex",
              alignItems: "center",
            };

            const sharedClass = cn(
              "flex w-full items-center gap-3 rounded-[10px] px-3 py-[9px] text-[13px] font-medium transition-colors duration-150",
              !isActive && "hover:bg-[#1a2f4e] hover:text-[#e0eeff]"
            );

            const content = (
              <>
                <span style={iconStyle}>
                  {item.meta?.icon ?? <ListIcon size={17} />}
                </span>
                {open && (
                  <span className="truncate leading-none">
                    {item.meta?.label ?? item.label ?? item.name}
                  </span>
                )}
              </>
            );

            return (
              <SidebarMenuItem key={item.key ?? item.name}>
                {item.route ? (
                  <SidebarMenuButton asChild className={sharedClass} style={btnStyle}>
                    <Link to={item.route} className="flex w-full items-center gap-3">
                      {content}
                    </Link>
                  </SidebarMenuButton>
                ) : (
                  <SidebarMenuButton className={sharedClass} style={btnStyle}>
                    {content}
                  </SidebarMenuButton>
                )}
              </SidebarMenuItem>
            );
          })}
        </SidebarMenu>
      </ShadcnSidebarContent>

      {/* ── Footer / collapse trigger ── */}
      <div
        style={{ backgroundColor: "#112640 ", borderTop: "1px solid #1e3a5f" }}
        className="px-2 py-3"
      >
        <ShadcnSidebarTrigger
          style={{ color: "#7fa8d4" }}
          className={cn(
            "flex items-center gap-3 rounded-[10px] px-3 py-[9px] text-[13px] w-full",
            "hover:bg-[#1a2f4e] hover:!text-[#c8daf4] transition-colors duration-150"
          )}
        />
      </div>
    </ShadcnSidebar>
  );
}

Sidebar.displayName = "Sidebar";

export default Sidebar;
export { Sidebar };
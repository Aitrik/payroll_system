import { Navigate, Outlet, useLocation, useSearchParams } from "react-router";
import { ROUTE_PERMISSIONS, ROUTES } from "@/config/routes";
import { FirstPasswordScreen, safeNextPath, useCan, useSession, useSessionExpiry } from "@/features/auth";
import { ErrorState, PageLoader } from "@/shared/components/states";
import { ForbiddenPage } from "./status-pages";

export function RequireSession() {
  useSessionExpiry();
  const { data: user, isPending, error, refetch } = useSession();
  const location = useLocation();

  if (isPending) return <PageLoader className="min-h-dvh" />;
  if (user) return user.mustChangePassword ? <FirstPasswordScreen /> : <Outlet />;
  // The server being down doesn't mean the user is signed out.
  if (error) return <ErrorState error={error} onRetry={refetch} />;

  const here = location.pathname + location.search;
  return <Navigate to={here === "/" ? ROUTES.login : `${ROUTES.login}?next=${encodeURIComponent(here)}`} replace />;
}

export function GuestOnly() {
  const { data: user, isPending } = useSession();
  const [params] = useSearchParams();
  if (isPending) return <PageLoader className="min-h-dvh" />;
  return user ? <Navigate to={safeNextPath(params.get("next"))} replace /> : <Outlet />;
}

export function RequirePermission() {
  const can = useCan();
  const { pathname } = useLocation();
  const needed = Object.entries(ROUTE_PERMISSIONS).find(([path]) => pathname === path || pathname.startsWith(`${path}/`))?.[1];
  return !needed || can(...needed) ? <Outlet /> : <ForbiddenPage />;
}

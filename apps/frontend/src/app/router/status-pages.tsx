import { CircleAlert, Lock, MapPinOff } from "lucide-react";
import { Link } from "react-router";
import { ROUTES } from "@/config/routes";
import { EmptyState } from "@/shared/components/states";
import { Button } from "@/shared/components/ui/button";

const homeButton = (
  <Button variant="outline" size="sm" asChild>
    <Link to={ROUTES.dashboard}>Go to dashboard</Link>
  </Button>
);

export const NotFoundPage = () => (
  <EmptyState icon={MapPinOff} title="Page not found" description="The address may be old or mistyped." action={homeButton} />
);

export const ForbiddenPage = () => (
  <EmptyState
    icon={Lock}
    title="You don't have access to this page"
    description="Ask your company admin if you need it."
    action={homeButton}
  />
);

export const RouteErrorPage = () => (
  <EmptyState
    icon={CircleAlert}
    title="This page ran into a problem"
    description="Reload to try again. If it keeps happening, tell your administrator."
    action={
      <Button variant="outline" size="sm" onClick={() => window.location.reload()}>
        Reload
      </Button>
    }
  />
);

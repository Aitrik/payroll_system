import { Link } from "react-router";
import { ROUTES } from "@/config/routes";
import { AuthLayout } from "../components/auth-layout";
import { LoginForm } from "../components/login-form";

export default function LoginPage() {
  return (
    <AuthLayout
      title="Sign in"
      description="Use your work email to open your company's payroll."
      footer={
        <>
          New here?{" "}
          <Link to={ROUTES.register} className="text-foreground font-medium underline-offset-4 hover:underline">
            Create a company
          </Link>
        </>
      }
    >
      <LoginForm />
    </AuthLayout>
  );
}

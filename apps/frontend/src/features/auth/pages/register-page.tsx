import { Link } from "react-router";
import { ROUTES } from "@/config/routes";
import { AuthLayout } from "../components/auth-layout";
import { RegisterForm } from "../components/register-form";

export default function RegisterPage() {
  return (
    <AuthLayout
      title="Create a company"
      description="You'll be its first admin and can add your team next."
      footer={
        <>
          Already have an account?{" "}
          <Link to={ROUTES.login} className="text-foreground font-medium underline-offset-4 hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <RegisterForm />
    </AuthLayout>
  );
}

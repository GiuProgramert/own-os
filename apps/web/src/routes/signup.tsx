import { createFileRoute, Link } from "@tanstack/react-router";
import { AuthLayout } from "@/components/auth-layout";

export const Route = createFileRoute("/signup")({
  component: Signup,
});

// Placeholder for the link on the login page, until this page is designed.
function Signup() {
  return (
    <AuthLayout
      title="Sign up isn't available yet"
      subtitle="Accounts are created by the administrator for now."
    >
      <Link to="/login" className="text-sm text-primary underline-offset-4 hover:underline">
        Back to login
      </Link>
    </AuthLayout>
  );
}

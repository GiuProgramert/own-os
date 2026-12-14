import { createFileRoute, Link } from '@tanstack/react-router';
import { AuthLayout } from '@/components/auth-layout';

export const Route = createFileRoute('/forgot-password')({
  component: ForgotPassword,
});

// Placeholder for the link on the login page, until this page is designed.
function ForgotPassword() {
  return (
    <AuthLayout
      title="Password reset isn't available yet"
      subtitle="Ask the administrator to help you get back in."
    >
      <Link to="/login" className="text-sm text-primary underline-offset-4 hover:underline">
        Back to login
      </Link>
    </AuthLayout>
  );
}

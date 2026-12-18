import { useState, type ComponentProps, type SubmitEvent } from "react";
import { createFileRoute, Link, redirect, useRouter } from "@tanstack/react-router";
import { isValidEmail, normalizeEmail } from "@repo/shared";
import { Eye, EyeOff, Info, LoaderCircle } from "lucide-react";
import { AuthLayout } from "@/components/auth-layout";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError } from "@/lib/api";
import { getCurrentUser, login } from "@/lib/auth";

interface LoginSearch {
  /** Page to open after logging in. */
  redirect?: string;
}

export const Route = createFileRoute("/login")({
  validateSearch: (search): LoginSearch => ({ redirect: safeRedirect(search.redirect) }),
  beforeLoad: async () => {
    if (await getCurrentUser()) redirect({ throw: true, to: "/" });
  },
  component: Login,
});

// Only paths of this app: a link to /login must not be able to send people to
// another site ("//evil.com" and "/\evil.com" are other sites too).
function safeRedirect(value: unknown): string | undefined {
  return typeof value === "string" && /^\/(?![/\\])/.test(value) ? value : undefined;
}

const linkClass = "text-sm text-primary underline-offset-4 hover:underline";

function Login() {
  const router = useRouter();
  const { redirect: redirectTo } = Route.useSearch();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setLoginError(null);

    const errors = {
      email: isValidEmail(normalizeEmail(email)) ? undefined : "Enter a valid email address.",
      password: password ? undefined : "Enter your password.",
    };
    setFieldErrors(errors);
    const invalidField = errors.email ? "email" : errors.password ? "password" : null;
    if (invalidField) {
      form.querySelector<HTMLInputElement>(`#${invalidField}`)?.focus();
      return;
    }

    setLoading(true);
    try {
      await login({ email, password });
      // Replace, so that "back" doesn't return to the login page.
      router.history.replace(redirectTo ?? "/");
    } catch (error) {
      setLoginError(loginErrorMessage(error));
      setLoading(false);
    }
  }

  return (
    <AuthLayout title="Log in to own-os" subtitle="Enter your email and password to continue.">
      <Card className="w-full">
        <CardContent>
          <form
            noValidate
            className="flex flex-col gap-4"
            onSubmit={(event) => void handleSubmit(event)}
          >
            {loginError && (
              <Alert variant="destructive">
                <Info />
                <AlertTitle>Couldn't log you in</AlertTitle>
                <AlertDescription>{loginError}</AlertDescription>
              </Alert>
            )}

            <Field
              id="email"
              label="Email"
              type="email"
              autoComplete="username"
              placeholder="you@example.com"
              value={email}
              error={fieldErrors.email}
              disabled={loading}
              onChange={(event) => {
                setEmail(event.target.value);
                setFieldErrors((errors) => ({ ...errors, email: undefined }));
              }}
            />

            <div className="flex flex-col items-end gap-2">
              <Field
                id="password"
                label="Password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="Enter your password"
                className="pr-10"
                value={password}
                error={fieldErrors.password}
                disabled={loading}
                onChange={(event) => {
                  setPassword(event.target.value);
                  setFieldErrors((errors) => ({ ...errors, password: undefined }));
                }}
              >
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute top-0.5 right-0.5"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  disabled={loading}
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? <EyeOff /> : <Eye />}
                </Button>
              </Field>
              <Link to="/forgot-password" className={linkClass}>
                Forgot password?
              </Link>
            </div>

            <Button type="submit" disabled={loading}>
              {loading && <LoaderCircle className="animate-spin" />}
              {loading ? "Logging in…" : "Log in"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <p className="text-sm text-muted-foreground">
        Don't have an account?{" "}
        <Link to="/signup" className={linkClass}>
          Sign up
        </Link>
      </p>
    </AuthLayout>
  );
}

interface FieldProps extends ComponentProps<typeof Input> {
  id: string;
  label: string;
  error?: string;
}

/** Labeled input with its error below. `children` are placed over the input. */
function Field({ id, label, error, disabled, children, ...inputProps }: FieldProps) {
  const errorId = `${id}-error`;
  return (
    <div className="group flex w-full flex-col gap-1.5" data-disabled={disabled}>
      <Label htmlFor={id} className={error && "text-destructive"}>
        {label}
      </Label>
      <div className="relative">
        <Input
          id={id}
          name={id}
          disabled={disabled}
          aria-invalid={!!error}
          aria-describedby={error && errorId}
          {...inputProps}
        />
        {children}
      </div>
      {error && (
        <p id={errorId} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

function loginErrorMessage(error: unknown): string {
  const status = error instanceof ApiError ? error.status : undefined;

  if (status === 401) return "Wrong email or password. Try again.";
  if (status === 429) return "Too many login attempts. Try again later.";

  return "Something went wrong. Try again in a moment.";
}

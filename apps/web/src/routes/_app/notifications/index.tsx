import { useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { BellOff, BellRing, Info, LoaderCircle, Smartphone } from "lucide-react";
import { AppPage } from "@/components/app-layout";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getPushStatus, turnOffPush, turnOnPush, type PushStatus } from "@/lib/push";

export const Route = createFileRoute("/_app/notifications/")({
  loader: () => getPushStatus(),
  component: Devices,
});

const OFF_DESCRIPTION = "Get notifications on this phone or computer, even when the app is closed.";

/** How each status looks (design/pages/notifications.pen). */
const STATUS_VIEW: Record<
  PushStatus,
  {
    badge: string;
    badgeVariant: "default" | "outline" | "destructive";
    description: string;
    alert?: { title: string; text: string };
  }
> = {
  off: { badge: "Off", badgeVariant: "outline", description: OFF_DESCRIPTION },
  on: {
    badge: "On",
    badgeVariant: "default",
    description: "This device gets your notifications, even when the app is closed.",
  },
  blocked: {
    badge: "Blocked",
    badgeVariant: "destructive",
    description: OFF_DESCRIPTION,
    alert: {
      title: "Notifications are blocked",
      text: "You didn't allow them earlier. Allow notifications for this site in your browser's settings, then reload the page.",
    },
  },
  "needs-install": {
    badge: "Not available",
    badgeVariant: "outline",
    description: OFF_DESCRIPTION,
    alert: {
      title: "Install the app first",
      text: "On iPhone, notifications only work in the installed app. In Safari, tap Share, then Add to Home Screen, and open the app from there.",
    },
  },
  unsupported: {
    badge: "Not available",
    badgeVariant: "outline",
    description: OFF_DESCRIPTION,
    alert: {
      title: "This browser can't get notifications",
      text: "Use a recent version of Chrome, Edge, Firefox or Safari, with the app opened over HTTPS.",
    },
  },
};

/** The Notifications app's only page: turns notifications on and off on this device. */
function Devices() {
  const router = useRouter();
  const status = Route.useLoaderData();
  const [pending, setPending] = useState<"on" | "off" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const view = STATUS_VIEW[status];
  const isOn = status === "on";

  const change = async (target: "on" | "off") => {
    setPending(target);
    setError(null);

    try {
      await (target === "on" ? turnOnPush() : turnOffPush());
      await router.invalidate();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setPending(null);
    }
  };

  return (
    <AppPage title="Devices" description="Choose where you get your notifications.">
      <Card className="w-full max-w-xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Smartphone aria-hidden className="size-4" />
            This device
            <Badge variant={view.badgeVariant}>{view.badge}</Badge>
          </CardTitle>
          <CardDescription>{view.description}</CardDescription>
        </CardHeader>

        {(view.alert ?? error) && (
          <CardContent className="flex flex-col gap-3">
            {view.alert && (
              <Alert>
                <Info />
                <AlertTitle>{view.alert.title}</AlertTitle>
                <AlertDescription>{view.alert.text}</AlertDescription>
              </Alert>
            )}
            {error && (
              <Alert variant="destructive">
                <Info />
                <AlertTitle>
                  {isOn ? "Couldn't turn notifications off" : "Couldn't turn notifications on"}
                </AlertTitle>
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
          </CardContent>
        )}

        <CardContent className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-center">
          {isOn ? (
            <Button
              variant="outline"
              disabled={pending !== null}
              onClick={() => void change("off")}
            >
              {pending === "off" ? <LoaderCircle className="animate-spin" /> : <BellOff />}
              {pending === "off" ? "Turning off…" : "Turn off"}
            </Button>
          ) : (
            <Button
              disabled={status !== "off" || pending !== null}
              onClick={() => void change("on")}
            >
              {pending === "on" ? <LoaderCircle className="animate-spin" /> : <BellRing />}
              {pending === "on" ? "Turning on…" : "Turn on notifications"}
            </Button>
          )}
          {(status === "off" || isOn) && (
            <p className="text-center text-sm text-muted-foreground sm:text-left">
              {isOn
                ? "Your other devices keep getting them."
                : "Your browser will ask for permission."}
            </p>
          )}
        </CardContent>
      </Card>
    </AppPage>
  );
}

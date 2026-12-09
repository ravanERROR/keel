import { rotateTokenAction } from "@/lib/actions";
import { requireUser } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default async function SettingsPage() {
  const user = await requireUser();

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Your extension token authenticates saves to the shared company desk.
        </p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Your extension token</CardTitle>
          <CardDescription>
            Paste this into Keel Assist. Saves are attributed to {user.name}.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p className="break-all rounded-lg bg-muted px-3 py-2 font-mono text-sm">{user.apiToken}</p>
          <form action={rotateTokenAction}>
            <Button type="submit" variant="outline">
              Rotate token
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
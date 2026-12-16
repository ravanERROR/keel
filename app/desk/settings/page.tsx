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
          Keel Assist connects to {user.name} while this browser is signed in. The access key stays hidden.
        </p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Extension access</CardTitle>
          <CardDescription>
            Reset access if a browser should stop saving as {user.name}. The new key is not shown.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={rotateTokenAction}>
            <Button type="submit" variant="outline">
              Reset extension access
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
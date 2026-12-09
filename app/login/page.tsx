import { Ship } from "lucide-react";
import { redirect } from "next/navigation";
import { loginAction } from "@/lib/actions";
import { getCurrentUser } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const user = await getCurrentUser();
  if (user) {
    if (user.role === "super_admin") redirect("/admin");
    redirect("/desk");
  }
  const { error } = await searchParams;

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-12">
      <Card className="w-full max-w-md">
        <CardHeader>
          <div className="mb-2 flex items-center gap-2 text-sm font-medium">
            <Ship className="size-4" />
            Keel
          </div>
          <CardTitle className="text-xl">Sign in</CardTitle>
          <CardDescription>
            Super admins manage companies and recruiters. Recruiters use the shared company desk.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={loginAction} className="flex flex-col gap-4">
            {error === "credentials" ? (
              <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                That email or password does not match.
              </p>
            ) : null}
            {error === "blocked" ? (
              <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                This account or company is blocked. Contact the platform administrator.
              </p>
            ) : null}
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="username"
                defaultValue="dev@northwind.example"
                required
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                defaultValue="keel-demo"
                required
              />
            </div>
            <Button type="submit" className="h-9">
              Sign in
            </Button>
            <p className="text-xs text-muted-foreground">
              Super admin: rina@northwind.example / keel-demo. Recruiter: dev@northwind.example /
              keel-demo.
            </p>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
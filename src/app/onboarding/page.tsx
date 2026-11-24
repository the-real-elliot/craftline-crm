'use client';

import Link from 'next/link';
import { AuthGuard } from '@/components/auth/auth-guard';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/hooks/use-auth';
import { ROUTES } from '@/lib/constants/routes';

function OnboardingPlaceholder() {
  const { user, profile, logout } = useAuth();

  return (
    <div className="min-h-screen bg-cl-bg text-cl-text-primary flex items-center justify-center p-4">
      <Card padding="lg" className="w-full max-w-lg">
        <CardHeader>
          <CardTitle>Welcome to Craftline, {profile?.displayName ?? user?.displayName ?? 'there'}</CardTitle>
          <CardDescription>
            Authentication is active. Full organization & workspace onboarding will be built in the next milestone.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          <Link href={ROUTES.SETTINGS.PROFILE}>
            <Button variant="primary" size="sm">Account settings</Button>
          </Link>
          <Link href={ROUTES.DASHBOARD}>
            <Button variant="outline" size="sm">Go to dashboard</Button>
          </Link>
          <Button variant="ghost" size="sm" onClick={() => logout()}>
            Sign out
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

export default function OnboardingPage() {
  return (
    <AuthGuard requireVerified>
      <OnboardingPlaceholder />
    </AuthGuard>
  );
}

'use client';

import Link from 'next/link';
import { AuthGuard } from '@/components/auth/auth-guard';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/lib/hooks/use-auth';
import { ROUTES } from '@/lib/constants/routes';

function DashboardPlaceholder() {
  const { user, profile, logout } = useAuth();

  return (
    <div className="min-h-screen bg-cl-bg text-cl-text-primary p-6">
      <div className="max-w-4xl mx-auto flex flex-col gap-6">
        <Card padding="lg">
          <CardHeader>
            <div className="flex items-center justify-between gap-4">
              <div>
                <CardTitle>Craftline Workspace</CardTitle>
                <CardDescription>
                  Signed in as {profile?.displayName ?? user?.email} ({user?.email})
                </CardDescription>
              </div>
              <Badge variant={user?.emailVerified ? 'success' : 'warning'}>
                {user?.emailVerified ? 'Verified' : 'Unverified'}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-3">
            <Link href={ROUTES.SETTINGS.PROFILE}>
              <Button variant="primary" size="sm">Account settings</Button>
            </Link>
            <Button variant="outline" size="sm" onClick={() => logout()}>
              Sign out
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <AuthGuard>
      <DashboardPlaceholder />
    </AuthGuard>
  );
}

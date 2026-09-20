'use client';

import { useState } from 'react';
import { Sidebar } from '@/components/Sidebar';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { cn } from '@/lib/utils';
import {
  UserPlus,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { useAuth } from '@/contexts/AuthContext';
import Link from 'next/link';

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const { user } = useAuth();

  return (
    <ProtectedRoute>
      <div className="min-h-screen bg-background text-foreground flex">
        {/* Sidebar */}
        <Sidebar isCollapsed={isCollapsed} setIsCollapsed={setIsCollapsed} />

        {/* Main content area */}
        <div
          className={cn(
            "flex-1 flex flex-col min-w-0 transition-all duration-200",
            isCollapsed ? "md:pl-14" : "md:pl-56"
          )}
        >
          {/* Top header bar */}
          <header className="sticky top-0 z-20 h-12 border-b border-border bg-background/80 backdrop-blur-md flex items-center justify-end px-6">
            {/* Actions */}
            <div className="flex items-center gap-2">
              {user?.userType === 'recruiter' && (
                <div className="hidden sm:flex items-center gap-1.5">
                  <Link href="/dashboard/jobs/new">
                    <Button variant="ghost" size="sm" className="h-7 gap-1.5 text-xs text-muted-foreground hover:text-foreground">
                      <UserPlus className="h-3.5 w-3.5" />
                      Post Job
                    </Button>
                  </Link>
                </div>
              )}

              {/* User avatar */}
              <Avatar className="h-6 w-6 ring-1 ring-border">
                <AvatarFallback className="bg-primary/5 text-primary text-2xs font-semibold">
                  {user?.name?.charAt(0).toUpperCase() || 'U'}
                </AvatarFallback>
              </Avatar>
            </div>
          </header>

          {/* Page content */}
          <main className="flex-1 overflow-y-auto">
            <div className="max-w-7xl mx-auto px-6 py-6">
              {children}
            </div>
          </main>
        </div>
      </div>
    </ProtectedRoute>
  );
}

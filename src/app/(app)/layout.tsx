import { AppHeader, BottomNav, Sidebar } from "@/components/layout/app-nav";
import { DollarWidget } from "@/components/dashboard/dollar-widget";
import { PullToRefresh } from "@/components/layout/pull-to-refresh";
import { Toaster } from "@/components/ui/toaster";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div className="flex min-h-dvh">
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <AppHeader>
            <DollarWidget />
          </AppHeader>
          <main className="mx-auto w-full max-w-6xl flex-1 overflow-x-clip px-4 pb-32 pt-5 sm:px-6 lg:px-10 lg:pb-12 lg:pt-2">
            <PullToRefresh>{children}</PullToRefresh>
          </main>
        </div>
      </div>
      <BottomNav />
      <Toaster />
    </>
  );
}

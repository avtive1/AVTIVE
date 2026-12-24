export default function DashboardLoading() {
  return (
    <div
      className="flex min-h-dvh w-full bg-[#F9FAFB]"
      role="status"
      aria-label="Loading dashboard"
    >
      <aside className="hidden w-[236px] shrink-0 border-r border-gray-200 bg-white p-5 lg:block xl:w-[272px]">
        <div className="h-8 w-28 animate-pulse rounded-lg bg-gray-100" />
        <div className="mt-6 h-11 w-full animate-pulse rounded-xl bg-gray-100" />
        <div className="mt-6 space-y-2.5">
          {[1, 2, 3, 4, 5, 6, 7].map((i) => (
            <div key={i} className="h-9 w-full animate-pulse rounded-lg bg-gray-100" />
          ))}
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="h-[88px] border-b border-gray-200 bg-white px-5 py-4 sm:px-7">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-2">
              <div className="h-5 w-40 animate-pulse rounded bg-gray-100" />
              <div className="h-3.5 w-60 animate-pulse rounded bg-gray-100" />
            </div>
            <div className="flex gap-2">
              <div className="size-9 animate-pulse rounded-lg bg-gray-100" />
              <div className="h-9 w-24 animate-pulse rounded-lg bg-gray-100" />
              <div className="h-9 w-20 animate-pulse rounded-lg bg-gray-100" />
            </div>
          </div>
        </div>

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-5 xl:px-6 xl:pt-4">
          <div className="mb-4 h-20 w-full animate-pulse rounded-xl border border-gray-200 bg-white" />
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_340px] xl:gap-5">
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="h-56 animate-pulse rounded-2xl border border-gray-200 bg-white" />
                <div className="h-56 animate-pulse rounded-2xl border border-gray-200 bg-white" />
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {[1, 2, 3, 4, 5, 6].map((i) => (
                  <div key={i} className="h-32 animate-pulse rounded-2xl border border-gray-200 bg-white" />
                ))}
              </div>
            </div>
            <div className="h-[460px] animate-pulse rounded-2xl border border-gray-200 bg-white" />
          </div>
        </main>
      </div>
    </div>
  );
}

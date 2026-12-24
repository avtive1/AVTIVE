export default function ProfileLoading() {
  return (
    <div
      className="flex min-h-dvh w-full bg-[#F9FAFB]"
      role="status"
      aria-label="Loading profile settings"
    >
      <aside className="hidden w-[236px] shrink-0 border-r border-gray-200 bg-white p-5 lg:block xl:w-[272px]">
        <div className="h-8 w-28 animate-pulse rounded-lg bg-gray-100" />
        <div className="mt-6 h-11 w-full animate-pulse rounded-xl bg-gray-100" />
        <div className="mt-6 space-y-2.5">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-9 w-full animate-pulse rounded-lg bg-gray-100" />
          ))}
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="h-[88px] border-b border-gray-200 bg-white px-5 py-4 sm:px-7">
          <div className="h-5 w-44 animate-pulse rounded bg-gray-100" />
          <div className="mt-2 h-3.5 w-64 animate-pulse rounded bg-gray-100" />
        </div>
        <div className="h-12 border-b border-gray-200 bg-white px-7 py-3">
          <div className="flex gap-6">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-4 w-24 animate-pulse rounded bg-gray-100" />
            ))}
          </div>
        </div>

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-6">
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-12 xl:col-span-8">
              <div className="h-64 animate-pulse rounded-2xl border border-gray-200 bg-white md:col-span-4" />
              <div className="h-[520px] animate-pulse rounded-2xl border border-gray-200 bg-white md:col-span-8" />
            </div>
            <div className="h-[480px] animate-pulse rounded-2xl border border-gray-200 bg-white xl:col-span-4" />
          </div>
        </main>
      </div>
    </div>
  );
}

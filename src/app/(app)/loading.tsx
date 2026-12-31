import { Logo } from "@/components/ui";

// Shown while a signed-in page reads the database: the top bar and the outline of a page, so nothing jumps.
export default function Loading() {
  return (
    <>
      <div className="bg-enamel text-white">
        <div className="mx-auto flex h-25 max-w-[1240px] items-start px-4 sm:px-6 lg:h-14">
          <span className="flex h-14 items-center gap-2.5 text-lg font-bold [font-stretch:112%]"><Logo />Team Data Hub</span>
        </div>
      </div>
      <main role="status" className="mx-auto w-full max-w-[1240px] flex-1 px-4 py-7 sm:px-6">
        <span className="sr-only">Loading</span>
        <div aria-hidden="true" className="skeleton">
          <div className="mb-8 h-9 w-52 rounded bg-line" />
          <div className="rounded-md bg-surface">
            <div className="h-10 rounded-t-md bg-sunk" />
            {[60, 45, 70, 50, 65, 40].map((w) => (
              <div key={w} className="flex items-center gap-5 border-t border-line px-5 py-5">
                <div className="h-6 w-10 rounded bg-ground" />
                <div className="h-4 rounded bg-ground" style={{ width: `${w}%` }} />
              </div>
            ))}
          </div>
        </div>
      </main>
    </>
  );
}

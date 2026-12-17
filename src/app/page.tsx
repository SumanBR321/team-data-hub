// Placeholder home page. The real fix queue (docs/ui-spec.md P3) is built in step 3.11.
export default function Home() {
  return (
    <main className="flex flex-1 items-center justify-center p-8">
      <div className="text-center">
        <h1 className="text-2xl font-semibold">Team Data Hub</h1>
        <p className="mt-2 text-sm opacity-70">Setup complete. Health check: /api/health</p>
      </div>
    </main>
  );
}

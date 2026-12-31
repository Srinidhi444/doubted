export function VoteSkeleton() {
  return (
    <div role="status" className="wait focus-column flex flex-1 flex-col gap-5">
      <span className="sr-only">Loading goals</span>
      <div className="h-5 w-40 rounded-sm bg-line" />
      <div className="min-h-72 flex-1 rounded-lg border border-line bg-white sm:max-h-96" />
      <div className="grid grid-cols-2 gap-3">
        <div className="h-14 rounded-md bg-line" />
        <div className="h-14 rounded-md bg-line" />
      </div>
    </div>
  );
}

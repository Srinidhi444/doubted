export default function Loading() {
  return (
    <div role="status" className="wait flex flex-col gap-10 lg:max-w-2xl">
      <span className="sr-only">Loading your result</span>
      <div className="h-9 w-3/4 rounded-sm bg-line" />
      <div className="h-32 w-56 rounded-sm bg-line" />
      <div className="aspect-[1200/630] w-full rounded-lg bg-line" />
    </div>
  );
}

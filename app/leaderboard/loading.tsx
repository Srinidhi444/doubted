export default function Loading() {
  return (
    <div role="status" className="wait flex flex-col gap-10">
      <span className="sr-only">Loading the leaderboard</span>
      <div className="h-14 w-4/5 rounded-sm bg-line" />
      {[0, 1, 2, 3].map((i) => <div key={i} className="h-8 rounded-sm bg-line" />)}
    </div>
  );
}

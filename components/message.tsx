/** Empty, error and "all done" screens share one shape. */
export function Message({
  title, children, action,
}: {
  title: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="rise my-auto flex flex-col items-start gap-5 py-10 lg:mx-auto lg:w-full lg:max-w-2xl">
      <h1 className="font-serif text-4xl leading-tight sm:text-5xl">{title}</h1>
      {children && <div className="max-w-md leading-relaxed text-muted">{children}</div>}
      {action}
    </div>
  );
}

export function ErrorNote({ children, id }: { children: React.ReactNode; id?: string }) {
  return (
    <p id={id} role="alert" className="border-l-2 border-accent pl-3 text-sm leading-relaxed">
      {children}
    </p>
  );
}

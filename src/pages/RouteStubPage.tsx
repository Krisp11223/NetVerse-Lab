export interface RouteStubPageProps {
  title: string;
  description: string;
}

export function RouteStubPage({ title, description }: RouteStubPageProps) {
  return (
    <section className="rounded-lg border border-slate-800 bg-slate-900/40 p-6">
      <h1 className="text-lg font-semibold text-slate-100">{title}</h1>
      <p className="mt-2 text-sm text-slate-400">{description}</p>
    </section>
  );
}

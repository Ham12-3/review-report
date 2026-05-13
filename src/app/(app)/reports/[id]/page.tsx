export default async function ReportDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="rounded-md border border-line bg-white p-6">
        <p className="text-sm font-semibold text-muted">Weekly report route</p>
        <h1 className="mt-2 text-2xl font-bold">{id}</h1>
        <p className="mt-3 text-sm leading-6 text-muted">Markdown and PDF export will attach to this report detail page.</p>
      </div>
    </div>
  );
}

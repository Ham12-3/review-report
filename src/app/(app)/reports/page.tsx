import Link from "next/link";

export default function ReportsPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="text-3xl font-bold">Weekly reports</h1>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">
        Report generation comes after review persistence and AI enrichment. The planned report will include rating trends,
        repeated issues, urgent reviews, recommended improvements, and owner actions.
      </p>
      <Link
        href="/dashboard"
        className="mt-6 inline-flex h-10 items-center rounded-md bg-evergreen px-4 text-sm font-bold text-white"
      >
        View dashboard signals
      </Link>
    </div>
  );
}

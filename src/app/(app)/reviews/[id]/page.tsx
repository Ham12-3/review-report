import Link from "next/link";

export default async function ReviewDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <Link href="/reviews" className="text-sm font-bold text-evergreen">
        Back to reviews
      </Link>
      <div className="mt-6 rounded-md border border-line bg-white p-6">
        <p className="text-sm font-semibold text-muted">Review detail route</p>
        <h1 className="mt-2 text-2xl font-bold">{id}</h1>
        <p className="mt-3 text-sm leading-6 text-muted">
          The MVP inbox uses a right-hand detail panel. This route is reserved for the persisted review detail workflow once
          database-backed review loading is connected.
        </p>
      </div>
    </div>
  );
}

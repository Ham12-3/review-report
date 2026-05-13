import { NextRequest, NextResponse } from "next/server";
import Papa from "papaparse";
import { buildImportedReview, csvReviewRowSchema } from "@/lib/review-contracts";

export async function POST(request: NextRequest) {
  const formData = await request.formData();
  const file = formData.get("file");

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "CSV file is required." }, { status: 400 });
  }

  const text = await file.text();
  const parsed = Papa.parse<Record<string, string>>(text, { header: true, skipEmptyLines: true });
  const reviews = parsed.data.flatMap((row, index) => {
    const result = csvReviewRowSchema.safeParse({
      customerName: row.customerName ?? row.customer_name ?? row.name,
      rating: row.rating,
      reviewText: row.reviewText ?? row.review_text ?? row.text ?? row.review,
      source: row.source,
      reviewDate: row.reviewDate ?? row.review_date ?? row.date
    });

    return result.success ? [buildImportedReview(result.data, index)] : [];
  });

  return NextResponse.json({
    count: reviews.length,
    reviews,
    warning: reviews.length === 0 ? "No valid rows found. Required columns: rating, reviewText, reviewDate." : null
  });
}

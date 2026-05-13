import { NextResponse } from "next/server";
import { sampleReviews } from "@/lib/sample-data";

export async function GET() {
  return NextResponse.json({
    reviews: sampleReviews,
    note: "Database-backed review listing will replace this sample response after Prisma is connected."
  });
}

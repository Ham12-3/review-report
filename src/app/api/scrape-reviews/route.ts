import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { NextRequest, NextResponse } from "next/server";
import { buildImportedReview } from "@/lib/review-contracts";
import { sampleReviews } from "@/lib/sample-data";

const execFileAsync = promisify(execFile);

type ScrapedReview = {
  customerName?: string;
  rating?: number;
  reviewText?: string;
  source?: string;
  sourceUrl?: string;
  reviewDate?: string | null;
};

type ScrapeGraphResult = {
  business?: {
    name?: string;
    address?: string | null;
    rating?: number | null;
    userRatingCount?: number | null;
    sourceUrl?: string | null;
  };
  reviews?: ScrapedReview[];
  discoveredUrls?: string[];
  attemptedUrls?: string[];
  errors?: Array<{ url?: string; error?: string }>;
};

export async function POST(request: NextRequest) {
  const payload = (await request.json()) as { query?: string; location?: string; reviewUrl?: string };
  const query = payload.query?.trim() ?? "";
  const location = payload.location?.trim() ?? "";
  const reviewUrl = payload.reviewUrl?.trim() ?? "";

  if (!query && !location && !reviewUrl) {
    return NextResponse.json({ error: "Enter a business name, location, or review page URL." }, { status: 400 });
  }

  if (process.env.SCRAPEGRAPH_ENABLED !== "true") {
    return NextResponse.json({
      provider: "scrapegraph_demo",
      business: {
        name: query || "Demo Local Business",
        address: location || null,
        rating: 4.3,
        userRatingCount: 128,
        sourceUrl: reviewUrl || null
      },
      reviews: sampleReviews,
      note:
        "ScrapeGraphAI raw scraping is scaffolded. Set SCRAPEGRAPH_ENABLED=true, install requirements-scrapegraph.txt, run playwright install, and configure OPENAI_API_KEY to scrape live public pages."
    });
  }

  try {
    const python = process.env.SCRAPEGRAPH_PYTHON || "python";
    const { stdout, stderr } = await execFileAsync(python, ["scripts/scrape_reviews.py", JSON.stringify({ query, location, reviewUrl })], {
      cwd: process.cwd(),
      timeout: 240_000,
      maxBuffer: 1024 * 1024 * 8,
      env: process.env
    });

    const scraped = JSON.parse(stdout) as ScrapeGraphResult;
    const reviews =
      scraped.reviews?.flatMap((review, index) => {
        if (!review.reviewText || !review.rating) return [];
        return [
          buildImportedReview(
            {
              customerName: review.customerName || "Customer",
              rating: review.rating,
              reviewText: review.reviewText,
              source: review.source || "ScrapeGraphAI",
              sourceUrl: review.sourceUrl || scraped.business?.sourceUrl || scraped.attemptedUrls?.[0],
              reviewDate: review.reviewDate ? new Date(review.reviewDate) : new Date()
            },
            index,
            "scraped-business"
          )
        ];
      }) ?? [];

    return NextResponse.json({
      provider: "scrapegraphai",
      business: scraped.business ?? {
        name: query || "Scraped business",
        address: location || null,
        rating: null,
        userRatingCount: null,
        sourceUrl: reviewUrl || null
      },
      reviews,
      discoveredUrls: scraped.discoveredUrls ?? [],
      attemptedUrls: scraped.attemptedUrls ?? [],
      scrapeErrors: scraped.errors ?? [],
      note: stderr ? `ScrapeGraphAI completed with warnings: ${stderr.slice(0, 500)}` : "Scraped public review data with ScrapeGraphAI."
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: "ScrapeGraphAI scrape failed.",
        detail: error instanceof Error ? error.message : "Unknown scrape error"
      },
      { status: 500 }
    );
  }
}

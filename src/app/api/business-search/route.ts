import { NextRequest, NextResponse } from "next/server";
import { buildImportedReview } from "@/lib/review-contracts";
import { sampleReviews } from "@/lib/sample-data";

type GooglePlace = {
  id?: string;
  name?: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  rating?: number;
  userRatingCount?: number;
  googleMapsUri?: string;
  reviews?: Array<{
    name?: string;
    rating?: number;
    publishTime?: string;
    relativePublishTimeDescription?: string;
    text?: { text?: string; languageCode?: string };
    originalText?: { text?: string; languageCode?: string };
    authorAttribution?: { displayName?: string; uri?: string; photoUri?: string };
  }>;
};

const placesBaseUrl = "https://places.googleapis.com/v1";

export async function POST(request: NextRequest) {
  const { query, location } = (await request.json()) as { query?: string; location?: string };
  const apiKey = process.env.GOOGLE_MAPS_API_KEY;
  const textQuery = [query, location].filter(Boolean).join(" ").trim();

  if (!textQuery) {
    return NextResponse.json({ error: "Business name or search query is required." }, { status: 400 });
  }

  if (!apiKey) {
    return NextResponse.json({
      provider: "demo",
      business: {
        name: query || "Demo Local Business",
        address: location || "Demo location",
        rating: 4.3,
        userRatingCount: 128,
        sourceUrl: null
      },
      reviews: sampleReviews,
      note: "Set GOOGLE_MAPS_API_KEY to fetch live Google Places review data."
    });
  }

  const searchResponse = await fetch(`${placesBaseUrl}/places:searchText`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": apiKey,
      "X-Goog-FieldMask": "places.id,places.displayName,places.formattedAddress,places.rating,places.userRatingCount,places.googleMapsUri"
    },
    body: JSON.stringify({ textQuery, maxResultCount: 1 })
  });

  if (!searchResponse.ok) {
    return NextResponse.json({ error: "Google Places search failed." }, { status: searchResponse.status });
  }

  const searchData = (await searchResponse.json()) as { places?: GooglePlace[] };
  const place = searchData.places?.[0];

  if (!place?.id) {
    return NextResponse.json({ error: "No matching business found." }, { status: 404 });
  }

  const detailsResponse = await fetch(`${placesBaseUrl}/places/${place.id}`, {
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": apiKey,
      "X-Goog-FieldMask": "id,displayName,formattedAddress,rating,userRatingCount,googleMapsUri,reviews"
    }
  });

  if (!detailsResponse.ok) {
    return NextResponse.json({ error: "Google Places details lookup failed." }, { status: detailsResponse.status });
  }

  const details = (await detailsResponse.json()) as GooglePlace;
  const reviews =
    details.reviews?.flatMap((review, index) => {
      const reviewText = review.originalText?.text ?? review.text?.text;
      if (!reviewText || !review.rating) return [];

      return [
        buildImportedReview(
          {
            customerName: review.authorAttribution?.displayName ?? "Google reviewer",
            rating: review.rating,
            reviewText,
            source: "Google",
            reviewDate: new Date(review.publishTime ?? Date.now())
          },
          index,
          details.id ?? place.id
        )
      ];
    }) ?? [];

  return NextResponse.json({
    provider: "google_places",
    business: {
      id: details.id ?? place.id,
      name: details.displayName?.text ?? place.displayName?.text ?? query,
      address: details.formattedAddress ?? place.formattedAddress,
      rating: details.rating ?? place.rating,
      userRatingCount: details.userRatingCount ?? place.userRatingCount,
      sourceUrl: details.googleMapsUri ?? place.googleMapsUri
    },
    reviews,
    note: reviews.length
      ? "Fetched reviews from Google Places. Review count may be limited by the provider response."
      : "Business found, but no review text was returned by the provider."
  });
}

"use client";

import { useEffect, useMemo, useState } from "react";
import Papa from "papaparse";
import {
  AlertTriangle,
  CheckCircle2,
  CircleDashed,
  Copy,
  MessageSquareText,
  Search,
  Sparkles,
  Star,
  XCircle
} from "lucide-react";
import {
  buildImportedReview,
  csvReviewRowSchema,
  ReviewRecord,
  Sentiment,
  themeLabels,
  Theme,
  Urgency
} from "@/lib/review-contracts";
import { sampleReviews } from "@/lib/sample-data";

const storageKey = "reviewradar:reviews";
const sourceKey = "reviewradar:review-source";

type ScrapeStage = {
  label: string;
  detail: string;
  status: "pending" | "active" | "done" | "error";
};

const sentimentTone: Record<Sentiment, string> = {
  positive: "bg-emerald-50 text-emerald-800",
  neutral: "bg-slate-100 text-slate-700",
  negative: "bg-red-50 text-red-800",
  mixed: "bg-amber-50 text-amber-800"
};

const urgencyTone: Record<Urgency, string> = {
  low: "bg-slate-100 text-slate-700",
  medium: "bg-amber-50 text-amber-800",
  high: "bg-red-50 text-red-800"
};

const formatDate = (value: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(value));

const getThemeCounts = (reviews: ReviewRecord[], predicate: (review: ReviewRecord) => boolean) => {
  const counts = new Map<Theme, number>();
  reviews.filter(predicate).forEach((review) => {
    review.themes.forEach((theme) => counts.set(theme, (counts.get(theme) ?? 0) + 1));
  });

  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([theme, count]) => ({ theme, count }));
};

export function ReviewWorkspace({ mode }: { mode: "dashboard" | "reviews" }) {
  const [reviews, setReviews] = useState<ReviewRecord[]>(sampleReviews);
  const [selectedId, setSelectedId] = useState(sampleReviews[0]?.id);
  const [reviewSource, setReviewSource] = useState<"sample" | "scraped" | "csv">("sample");
  const [query, setQuery] = useState("");
  const [businessQuery, setBusinessQuery] = useState("");
  const [businessLocation, setBusinessLocation] = useState("");
  const [reviewUrl, setReviewUrl] = useState("");
  const [sentiment, setSentiment] = useState<"all" | Sentiment>("all");
  const [lookupMessage, setLookupMessage] = useState(
    "Ready to scrape public review pages with ScrapeGraphAI. Enter a business or paste a review page URL."
  );
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [scrapeStages, setScrapeStages] = useState<ScrapeStage[]>([
    { label: "Input", detail: "Waiting for a business or review URL", status: "pending" },
    { label: "Discovery", detail: "Find likely public review pages", status: "pending" },
    { label: "Scrape", detail: "Read visible review page content", status: "pending" },
    { label: "Extract", detail: "Convert reviews into structured records", status: "pending" },
    { label: "Analyze", detail: "Classify sentiment, themes, urgency, and replies", status: "pending" }
  ]);
  const [scrapeStartedAt, setScrapeStartedAt] = useState<string | null>(null);
  const [scrapeFinishedAt, setScrapeFinishedAt] = useState<string | null>(null);
  const [scrapeUrls, setScrapeUrls] = useState<string[]>([]);
  const [scrapeErrors, setScrapeErrors] = useState<string[]>([]);

  useEffect(() => {
    const stored = window.localStorage.getItem(storageKey);
    if (stored) {
      setReviews(JSON.parse(stored) as ReviewRecord[]);
      setReviewSource((window.localStorage.getItem(sourceKey) as "sample" | "scraped" | "csv" | null) ?? "sample");
    }
  }, []);

  useEffect(() => {
    window.localStorage.setItem(storageKey, JSON.stringify(reviews));
    window.localStorage.setItem(sourceKey, reviewSource);
  }, [reviewSource, reviews]);

  const filteredReviews = useMemo(() => {
    return reviews.filter((review) => {
      const matchesSentiment = sentiment === "all" || review.sentiment === sentiment;
      const haystack = `${review.customerName} ${review.reviewText} ${review.source} ${review.summary}`.toLowerCase();
      return matchesSentiment && haystack.includes(query.toLowerCase());
    });
  }, [query, reviews, sentiment]);

  const selectedReview = reviews.find((review) => review.id === selectedId) ?? filteredReviews[0] ?? reviews[0];

  const metrics = useMemo(() => {
    const total = reviews.length || 1;
    const average = reviews.reduce((sum, review) => sum + review.rating, 0) / total;
    const negative = reviews.filter((review) => review.sentiment === "negative").length;
    const positive = reviews.filter((review) => review.sentiment === "positive").length;
    const urgent = reviews.filter((review) => review.urgency === "high" && review.replyStatus !== "copied").length;
    const praiseThemes = getThemeCounts(reviews, (review) => review.sentiment === "positive");
    const complaintThemes = getThemeCounts(reviews, (review) => ["negative", "mixed"].includes(review.sentiment));

    return { average, total: reviews.length, negative, positive, urgent, praiseThemes, complaintThemes };
  }, [reviews]);

  const importCsv = (file: File) => {
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: (result) => {
        const imported = result.data.flatMap((row, index) => {
          const parsed = csvReviewRowSchema.safeParse({
            customerName: row.customerName ?? row.customer_name ?? row.name,
            rating: row.rating,
            reviewText: row.reviewText ?? row.review_text ?? row.text ?? row.review,
            source: row.source,
            sourceUrl: row.sourceUrl ?? row.source_url ?? row.url,
            reviewDate: row.reviewDate ?? row.review_date ?? row.date
          });

          return parsed.success ? [buildImportedReview(parsed.data, index)] : [];
        });

        if (imported.length === 0) {
          setLookupMessage("No valid rows found. Required columns: rating, reviewText, reviewDate.");
          return;
        }

        setReviews((current) => [...imported, ...current]);
        setReviewSource("csv");
        setSelectedId(imported[0].id);
        setLookupMessage(`Imported ${imported.length} review${imported.length === 1 ? "" : "s"} from ${file.name}.`);
      }
    });
  };

  const searchOnlineReviews = async () => {
    if (!businessQuery.trim() && !businessLocation.trim() && !reviewUrl.trim()) {
      setLookupMessage("Enter a business name, location, or review page URL.");
      return;
    }

    const hasDirectUrl = Boolean(reviewUrl.trim());
    setIsLookingUp(true);
    setScrapeStartedAt(new Date().toISOString());
    setScrapeFinishedAt(null);
    setScrapeUrls([]);
    setScrapeErrors([]);
    setScrapeStages([
      {
        label: "Input",
        detail: hasDirectUrl ? "Using the supplied review page URL" : "Using business name and location",
        status: "done"
      },
      {
        label: "Discovery",
        detail: hasDirectUrl ? "Skipped because a direct URL was supplied" : "Searching for likely public review pages",
        status: hasDirectUrl ? "done" : "active"
      },
      { label: "Scrape", detail: "Waiting to read page content", status: "pending" },
      { label: "Extract", detail: "Waiting for structured review extraction", status: "pending" },
      { label: "Analyze", detail: "Waiting to classify reviews and draft replies", status: "pending" }
    ]);
    setLookupMessage("Scraping public review sources with ScrapeGraphAI...");

    try {
      const response = await fetch("/api/scrape-reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: businessQuery, location: businessLocation, reviewUrl })
      });
      const data = (await response.json()) as {
        error?: string;
        detail?: string;
        provider?: string;
        business?: { name?: string; rating?: number; userRatingCount?: number; sourceUrl?: string | null };
        reviews?: ReviewRecord[];
        discoveredUrls?: string[];
        attemptedUrls?: string[];
        scrapeErrors?: Array<{ url?: string; error?: string }>;
        note?: string;
      };

      if (!response.ok || data.error) {
        setScrapeStages((current) =>
          current.map((stage) =>
            ["Discovery", "Scrape", "Extract"].includes(stage.label) && stage.status !== "done"
              ? { ...stage, status: "error", detail: data.error ?? "Scrape failed" }
              : stage
          )
        );
        setLookupMessage(data.detail ? `${data.error} ${data.detail}` : data.error ?? "Review lookup failed.");
        return;
      }

      const scrapedCount = data.reviews?.length ?? 0;
      const attemptedUrls = data.attemptedUrls?.length ? data.attemptedUrls : data.discoveredUrls ?? [];
      setScrapeUrls(attemptedUrls);
      setScrapeErrors((data.scrapeErrors ?? []).map((item) => `${item.url ?? "Unknown URL"}: ${item.error ?? "Scrape failed"}`));
      if (data.provider === "scrapegraphai") {
        const scrapedReviews = data.reviews ?? [];
        setReviews(scrapedReviews);
        setReviewSource("scraped");
        setSelectedId(scrapedReviews[0]?.id);
      } else if (data.reviews?.length) {
        setReviews(data.reviews);
        setReviewSource("sample");
        setSelectedId(data.reviews[0].id);
      }

      const businessName = data.business?.name ?? businessQuery;
      const provider = data.provider === "scrapegraphai" ? "ScrapeGraphAI" : "sample data";
      setScrapeStages([
        {
          label: "Input",
          detail: hasDirectUrl ? "Used supplied review page URL" : "Used business name and location",
          status: "done"
        },
        {
          label: "Discovery",
          detail: hasDirectUrl
            ? "Direct URL supplied"
            : attemptedUrls.length
              ? `Found ${attemptedUrls.length} candidate review page${attemptedUrls.length === 1 ? "" : "s"}`
              : "No candidate review pages were discovered",
          status: "done"
        },
        {
          label: "Scrape",
          detail: data.provider === "scrapegraphai" ? "ScrapeGraphAI completed the page read" : "Loaded sample fallback data",
          status: "done"
        },
        {
          label: "Extract",
          detail: scrapedCount > 0 ? `Extracted ${scrapedCount} visible review records` : "No visible review text was extracted",
          status: scrapedCount > 0 ? "done" : "error"
        },
        {
          label: "Analyze",
          detail: scrapedCount > 0 ? "Reviews classified and replies drafted" : "Analysis skipped because no reviews were extracted",
          status: scrapedCount > 0 ? "done" : "pending"
        }
      ]);
      setLookupMessage(
        `${businessName}: loaded ${data.reviews?.length ?? 0} review${data.reviews?.length === 1 ? "" : "s"} from ${provider}. ${
          data.reviews?.length === 0 ? "No visible review text was found on the scraped pages." : data.note ?? ""
        }`
      );
    } catch {
      setScrapeStages((current) =>
        current.map((stage) =>
          stage.status === "active" || stage.status === "pending"
            ? { ...stage, status: "error", detail: "Request failed before this stage completed" }
            : stage
        )
      );
      setLookupMessage("Review lookup failed. Check your network connection and provider configuration.");
    } finally {
      setIsLookingUp(false);
      setScrapeFinishedAt(new Date().toISOString());
    }
  };

  const updateReplyStatus = (reviewId: string) => {
    setReviews((current) =>
      current.map((review) =>
        review.id === reviewId ? { ...review, replyStatus: "copied", updatedAt: new Date().toISOString() } : review
      )
    );
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <div className="mb-7 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-sm font-semibold text-evergreen">
            {reviewSource === "scraped" ? "Live scraped review intelligence" : reviewSource === "csv" ? "Imported review intelligence" : "Sample workspace"}
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-normal text-ink">
            {mode === "dashboard" ? "Dashboard" : "Review inbox"}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">
            Search public review pages, classify the recurring signals, and move replies through a clear approval flow.
          </p>
        </div>
      </div>

      <section className="mb-5 rounded-md border border-line bg-white p-4">
        <div className="grid gap-3 xl:grid-cols-[1fr_1fr_1.2fr_auto]">
          <input
            value={businessQuery}
            onChange={(event) => setBusinessQuery(event.target.value)}
            placeholder="Business name, e.g. The Ivy Chelsea Garden"
            className="h-11 rounded-md border border-line px-3 text-sm outline-none focus:border-evergreen"
          />
          <input
            value={businessLocation}
            onChange={(event) => setBusinessLocation(event.target.value)}
            placeholder="Town, postcode, or address"
            className="h-11 rounded-md border border-line px-3 text-sm outline-none focus:border-evergreen"
          />
          <input
            value={reviewUrl}
            onChange={(event) => setReviewUrl(event.target.value)}
            placeholder="Optional review page URL"
            className="h-11 rounded-md border border-line px-3 text-sm outline-none focus:border-evergreen"
          />
          <button
            onClick={searchOnlineReviews}
            disabled={isLookingUp}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-evergreen px-4 text-sm font-bold text-white shadow-soft transition hover:bg-[#1d594a] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Search className="h-4 w-4" />
            {isLookingUp ? "Scraping" : "Scrape reviews"}
          </button>
        </div>
        <div className="mt-3 flex flex-col gap-2 text-sm text-muted md:flex-row md:items-center md:justify-between">
          <p>{lookupMessage}</p>
          <label className="cursor-pointer font-bold text-evergreen">
            CSV fallback
            <input
              className="sr-only"
              type="file"
              accept=".csv,text/csv"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) importCsv(file);
                event.target.value = "";
              }}
            />
          </label>
        </div>
      </section>

      <section className="mb-6 rounded-md border border-line bg-white p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
          <div>
            <h2 className="text-lg font-bold">Scrape run</h2>
            <p className="mt-1 text-sm leading-6 text-muted">
              Watch ReviewRadar discover public pages, scrape visible review text, and turn it into inbox-ready intelligence.
            </p>
          </div>
          <div className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">
            {isLookingUp ? "Running" : scrapeFinishedAt ? "Last run complete" : "Ready"}
          </div>
        </div>
        <div className="mt-5 h-2 rounded-full bg-slate-100">
          <div
            className="h-2 rounded-full bg-evergreen transition-all"
            style={{
              width: `${Math.round((scrapeStages.filter((stage) => stage.status === "done").length / scrapeStages.length) * 100)}%`
            }}
          />
        </div>
        <div className="mt-5 grid gap-3 md:grid-cols-5">
          {scrapeStages.map((stage) => (
            <div key={stage.label} className="rounded-md border border-line bg-[#FBFAF6] p-3">
              <div className="flex items-center gap-2">
                <StageIcon status={stage.status} />
                <p className="text-sm font-bold text-ink">{stage.label}</p>
              </div>
              <p className="mt-2 min-h-10 text-xs leading-5 text-muted">{stage.detail}</p>
            </div>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap gap-3 text-xs text-muted">
          <span>Model: gpt-5.5</span>
          <span>Engine: ScrapeGraphAI</span>
          {scrapeStartedAt && <span>Started: {new Date(scrapeStartedAt).toLocaleTimeString("en-GB")}</span>}
          {scrapeFinishedAt && <span>Finished: {new Date(scrapeFinishedAt).toLocaleTimeString("en-GB")}</span>}
        </div>
        {(scrapeUrls.length > 0 || scrapeErrors.length > 0) && (
          <div className="mt-5 grid gap-4 lg:grid-cols-2">
            {scrapeUrls.length > 0 && (
              <div>
                <p className="text-sm font-bold text-ink">Pages attempted</p>
                <div className="mt-2 space-y-2">
                  {scrapeUrls.map((url) => (
                    <a
                      key={url}
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="block truncate rounded-md bg-slate-50 px-3 py-2 text-xs font-semibold text-evergreen hover:underline"
                    >
                      {url}
                    </a>
                  ))}
                </div>
              </div>
            )}
            {scrapeErrors.length > 0 && (
              <div>
                <p className="text-sm font-bold text-ink">Scrape warnings</p>
                <div className="mt-2 space-y-2">
                  {scrapeErrors.slice(0, 3).map((error) => (
                    <p key={error} className="rounded-md bg-red-50 px-3 py-2 text-xs leading-5 text-brick">
                      {error}
                    </p>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      <section className="mb-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Average rating" value={metrics.average.toFixed(1)} note="From current review set" icon={Star} />
        <MetricCard
          label="Total reviews"
          value={String(metrics.total)}
          note={reviewSource === "sample" ? "Sample reviews loaded" : reviewSource === "csv" ? "CSV imported reviews" : "Scraped public reviews"}
          icon={MessageSquareText}
        />
        <MetricCard label="Negative reviews" value={String(metrics.negative)} note="Needs careful handling" tone="danger" icon={AlertTriangle} />
        <MetricCard label="Urgent replies" value={String(metrics.urgent)} note="High urgency not copied" tone="warning" icon={Sparkles} />
      </section>

      {mode === "dashboard" && (
        <section className="mb-6 grid gap-4 xl:grid-cols-[1.4fr_1fr]">
          <div className="rounded-md border border-line bg-white p-5">
            <h2 className="text-lg font-bold">Repeated complaint themes</h2>
            <div className="mt-5 space-y-4">
              {metrics.complaintThemes.map((item) => (
                <ThemeBar key={item.theme} label={themeLabels[item.theme]} count={item.count} max={metrics.total} tone="danger" />
              ))}
            </div>
          </div>
          <div className="rounded-md border border-line bg-white p-5">
            <h2 className="text-lg font-bold">Top praise themes</h2>
            <div className="mt-5 space-y-4">
              {metrics.praiseThemes.map((item) => (
                <ThemeBar key={item.theme} label={themeLabels[item.theme]} count={item.count} max={metrics.total} tone="success" />
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_420px]">
        <div className="overflow-hidden rounded-md border border-line bg-white">
          <div className="flex flex-col gap-3 border-b border-line p-4 md:flex-row md:items-center md:justify-between">
            <div className="relative w-full md:max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search reviews"
                className="h-10 w-full rounded-md border border-line bg-white pl-9 pr-3 text-sm outline-none focus:border-evergreen"
              />
            </div>
            <select
              value={sentiment}
              onChange={(event) => setSentiment(event.target.value as "all" | Sentiment)}
              className="h-10 rounded-md border border-line bg-white px-3 text-sm outline-none focus:border-evergreen"
            >
              <option value="all">All sentiment</option>
              <option value="positive">Positive</option>
              <option value="mixed">Mixed</option>
              <option value="neutral">Neutral</option>
              <option value="negative">Negative</option>
            </select>
          </div>
          <div className="divide-y divide-line">
            {filteredReviews.length === 0 && (
              <div className="px-4 py-12 text-center">
                <p className="font-bold text-ink">No reviews loaded</p>
                <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">
                  ScrapeGraphAI ran, but no visible review text was returned. Try a direct public review page URL, or use CSV fallback
                  for sources that block automated access.
                </p>
              </div>
            )}
            {filteredReviews.map((review) => (
              <button
                key={review.id}
                onClick={() => setSelectedId(review.id)}
                className={`block w-full px-4 py-4 text-left transition hover:bg-paper ${
                  selectedReview?.id === review.id ? "bg-[#FBFAF6]" : "bg-white"
                }`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-ink">{review.customerName}</span>
                  <span className="text-sm text-muted">{review.rating}/5</span>
                  <Badge className={sentimentTone[review.sentiment]}>{review.sentiment}</Badge>
                  <Badge className={urgencyTone[review.urgency]}>{review.urgency}</Badge>
                </div>
                <p className="mt-2 line-clamp-2 text-sm leading-6 text-muted">{review.reviewText}</p>
                <div className="mt-3 flex flex-wrap gap-2 text-xs text-muted">
                  <span>{review.source}</span>
                  <span>{formatDate(review.reviewDate)}</span>
                  <span>{review.replyStatus.replace("_", " ")}</span>
                  {review.sourceUrl && <span className="font-semibold text-evergreen">Source link available</span>}
                </div>
              </button>
            ))}
          </div>
        </div>

        {selectedReview && (
          <aside className="rounded-md border border-line bg-white p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold">{selectedReview.customerName}</h2>
                {selectedReview.sourceUrl && (
                  <a
                    href={selectedReview.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 inline-flex text-sm font-bold text-evergreen hover:underline"
                  >
                    Open source review
                  </a>
                )}
                <p className="mt-1 text-sm text-muted">
                  {selectedReview.source} • {formatDate(selectedReview.reviewDate)}
                </p>
              </div>
              <Badge className={urgencyTone[selectedReview.urgency]}>{selectedReview.urgency}</Badge>
            </div>
            <p className="mt-5 rounded-md bg-paper p-4 text-sm leading-6 text-ink">{selectedReview.reviewText}</p>
            <div className="mt-5">
              <h3 className="text-sm font-bold uppercase tracking-wide text-muted">AI classification</h3>
              <p className="mt-2 text-sm leading-6 text-ink">{selectedReview.summary}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {selectedReview.themes.map((theme) => (
                  <Badge key={theme} className="bg-slate-100 text-slate-700">
                    {themeLabels[theme]}
                  </Badge>
                ))}
              </div>
              <p className="mt-4 text-sm leading-6 text-muted">{selectedReview.suggestedAction}</p>
            </div>
            <div className="mt-5">
              <h3 className="text-sm font-bold uppercase tracking-wide text-muted">Draft reply</h3>
              <textarea
                className="mt-2 min-h-40 w-full resize-none rounded-md border border-line p-3 text-sm leading-6 outline-none focus:border-evergreen"
                value={selectedReview.aiReply}
                onChange={(event) => {
                  const value = event.target.value;
                  setReviews((current) =>
                    current.map((review) => (review.id === selectedReview.id ? { ...review, aiReply: value } : review))
                  );
                }}
              />
              <button
                onClick={async () => {
                  await navigator.clipboard.writeText(selectedReview.aiReply);
                  updateReplyStatus(selectedReview.id);
                }}
                className="mt-3 inline-flex h-10 items-center justify-center gap-2 rounded-md bg-ink px-4 text-sm font-bold text-white transition hover:bg-[#303A45]"
              >
                {selectedReview.replyStatus === "copied" ? <CheckCircle2 className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {selectedReview.replyStatus === "copied" ? "Copied" : "Copy approved reply"}
              </button>
            </div>
          </aside>
        )}
      </section>
    </div>
  );
}

function MetricCard({
  label,
  value,
  note,
  icon: Icon,
  tone = "default"
}: {
  label: string;
  value: string;
  note: string;
  icon: typeof Star;
  tone?: "default" | "danger" | "warning";
}) {
  const color = tone === "danger" ? "text-brick" : tone === "warning" ? "text-amber" : "text-evergreen";

  return (
    <div className="rounded-md border border-line bg-white p-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-bold text-muted">{label}</p>
        <Icon className={`h-5 w-5 ${color}`} />
      </div>
      <p className={`mt-3 text-4xl font-bold ${color}`}>{value}</p>
      <p className="mt-2 text-sm text-muted">{note}</p>
    </div>
  );
}

function ThemeBar({
  label,
  count,
  max,
  tone
}: {
  label: string;
  count: number;
  max: number;
  tone: "danger" | "success";
}) {
  const percent = Math.max(8, Math.round((count / Math.max(max, 1)) * 100));
  const color = tone === "danger" ? "bg-brick" : "bg-evergreen";

  return (
    <div>
      <div className="mb-2 flex items-center justify-between text-sm">
        <span className="font-semibold">{label}</span>
        <span className="text-muted">{count}</span>
      </div>
      <div className="h-2 rounded-full bg-slate-100">
        <div className={`h-2 rounded-full ${color}`} style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

function Badge({ children, className }: { children: React.ReactNode; className: string }) {
  return <span className={`rounded-full px-2.5 py-1 text-xs font-bold capitalize ${className}`}>{children}</span>;
}

function StageIcon({ status }: { status: ScrapeStage["status"] }) {
  if (status === "done") {
    return <CheckCircle2 className="h-4 w-4 text-evergreen" />;
  }

  if (status === "error") {
    return <XCircle className="h-4 w-4 text-brick" />;
  }

  if (status === "active") {
    return <CircleDashed className="h-4 w-4 animate-spin text-amber" />;
  }

  return <CircleDashed className="h-4 w-4 text-slate-400" />;
}

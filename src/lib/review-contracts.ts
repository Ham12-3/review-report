import { z } from "zod";

export const sentimentSchema = z.enum(["positive", "neutral", "negative", "mixed"]);
export const urgencySchema = z.enum(["low", "medium", "high"]);
export const replyStatusSchema = z.enum(["draft", "needs_review", "approved", "copied", "skipped"]);
export const replyToneSchema = z.enum(["professional", "warm", "friendly", "luxury", "short_direct"]);

export const themeSchema = z.enum([
  "waiting_time",
  "staff_behaviour",
  "cleanliness",
  "price",
  "booking_issue",
  "service_quality",
  "communication",
  "product_quality",
  "other"
]);

export const aiClassificationSchema = z.object({
  sentiment: sentimentSchema,
  themes: z.array(themeSchema).min(1),
  urgency: urgencySchema,
  summary: z.string().min(8).max(240),
  suggestedAction: z.string().min(8).max(300)
});

export const csvReviewRowSchema = z.object({
  customerName: z.string().optional().default("Customer"),
  rating: z.coerce.number().int().min(1).max(5),
  reviewText: z.string().min(5),
  source: z.string().optional().default("CSV"),
  sourceUrl: z.string().url().optional(),
  reviewDate: z.coerce.date()
});

export type Sentiment = z.infer<typeof sentimentSchema>;
export type Urgency = z.infer<typeof urgencySchema>;
export type ReplyStatus = z.infer<typeof replyStatusSchema>;
export type ReplyTone = z.infer<typeof replyToneSchema>;
export type Theme = z.infer<typeof themeSchema>;
export type AIClassification = z.infer<typeof aiClassificationSchema>;

export type ReviewRecord = {
  id: string;
  businessId: string;
  locationId?: string;
  customerName: string;
  rating: number;
  reviewText: string;
  source: string;
  sourceUrl?: string;
  reviewDate: string;
  sentiment: Sentiment;
  themes: Theme[];
  urgency: Urgency;
  summary: string;
  suggestedAction: string;
  replyStatus: ReplyStatus;
  aiReply: string;
  createdAt: string;
  updatedAt: string;
};

export const themeLabels: Record<Theme, string> = {
  waiting_time: "Waiting time",
  staff_behaviour: "Staff behaviour",
  cleanliness: "Cleanliness",
  price: "Price",
  booking_issue: "Booking issue",
  service_quality: "Service quality",
  communication: "Communication",
  product_quality: "Product quality",
  other: "Other"
};

export const classifyLocally = (rating: number, text: string): AIClassification => {
  const lower = text.toLowerCase();
  const themes = new Set<Theme>();

  if (/(wait|queue|late|slow|delay|minutes|hour)/.test(lower)) themes.add("waiting_time");
  if (/(staff|team|rude|friendly|helpful|manager|reception)/.test(lower)) themes.add("staff_behaviour");
  if (/(clean|dirty|hygiene|spotless|mess)/.test(lower)) themes.add("cleanliness");
  if (/(price|expensive|cheap|cost|value|fee)/.test(lower)) themes.add("price");
  if (/(book|appointment|reservation|cancel|reschedule)/.test(lower)) themes.add("booking_issue");
  if (/(service|experience|care|repair|treatment)/.test(lower)) themes.add("service_quality");
  if (/(call|email|message|update|communication|reply)/.test(lower)) themes.add("communication");
  if (/(product|meal|food|part|room|equipment)/.test(lower)) themes.add("product_quality");
  if (themes.size === 0) themes.add("other");

  const hasNegativeWords = /(bad|terrible|awful|rude|dirty|broken|never|complaint|poor|disappointed)/.test(lower);
  const hasPositiveWords = /(great|excellent|lovely|friendly|clean|amazing|recommend|perfect|helpful)/.test(lower);
  const sentiment =
    rating <= 2 || hasNegativeWords
      ? hasPositiveWords
        ? "mixed"
        : "negative"
      : rating === 3
        ? "neutral"
        : hasNegativeWords
          ? "mixed"
          : "positive";

  const urgency = sentiment === "negative" && (rating <= 2 || /(refund|unsafe|legal|angry|manager)/.test(lower))
    ? "high"
    : sentiment === "negative" || sentiment === "mixed"
      ? "medium"
      : "low";

  const firstTheme = Array.from(themes)[0];
  return {
    sentiment,
    themes: Array.from(themes),
    urgency,
    summary: `${themeLabels[firstTheme]} is the main signal in this ${sentiment} review.`,
    suggestedAction:
      urgency === "high"
        ? "Reply promptly, acknowledge the concern, and move the conversation to a private contact channel."
        : sentiment === "positive"
          ? "Thank the customer and reinforce the specific thing they appreciated."
          : "Acknowledge the feedback and review the operational pattern behind this theme."
  };
};

export const draftReply = (review: Pick<ReviewRecord, "customerName" | "rating" | "reviewText" | "sentiment" | "themes">) => {
  const name = review.customerName || "there";

  if (review.sentiment === "positive") {
    return `Thank you, ${name}. We really appreciate your kind review and are glad the experience stood out for the right reasons. We look forward to welcoming you again soon.`;
  }

  if (review.sentiment === "neutral" || review.sentiment === "mixed") {
    return `Thank you for your feedback, ${name}. We are glad there were positives in your experience, and we are sorry some parts did not run as smoothly as they should have. Please contact us directly so we can understand what happened and improve.`;
  }

  return `Thank you for taking the time to share this, ${name}. We are sorry your experience did not meet expectations. We would like to understand this properly, so please contact us directly and a member of the team will follow up.`;
};

export const buildImportedReview = (
  row: z.infer<typeof csvReviewRowSchema>,
  index: number,
  businessId = "demo-business"
): ReviewRecord => {
  const classification = classifyLocally(row.rating, row.reviewText);
  const now = new Date().toISOString();
  const review: ReviewRecord = {
    id: `csv-${Date.now()}-${index}`,
    businessId,
    customerName: row.customerName || "Customer",
    rating: row.rating,
    reviewText: row.reviewText,
    source: row.source || "CSV",
    sourceUrl: row.sourceUrl,
    reviewDate: row.reviewDate.toISOString(),
    replyStatus: "needs_review",
    aiReply: "",
    createdAt: now,
    updatedAt: now,
    ...classification
  };

  return {
    ...review,
    aiReply: draftReply(review)
  };
};

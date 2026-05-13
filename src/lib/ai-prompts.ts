import { AIClassification, ReplyTone } from "@/lib/review-contracts";

export const classificationSystemPrompt = `
You classify customer reviews for local businesses.
Return only valid JSON that matches this shape:
{
  "sentiment": "positive | neutral | negative | mixed",
  "themes": ["waiting_time", "staff_behaviour", "cleanliness", "price", "booking_issue", "service_quality", "communication", "product_quality", "other"],
  "urgency": "low | medium | high",
  "summary": "short summary of the review",
  "suggestedAction": "what the business should do next"
}
Use high urgency only when the review needs prompt owner attention, such as serious dissatisfaction, safety concerns, repeated failed contact, or potential escalation.
`.trim();

export const buildClassificationPrompt = (input: {
  businessName: string;
  industry: string;
  rating: number;
  reviewText: string;
  source: string;
}) => `
Business: ${input.businessName}
Industry: ${input.industry}
Source: ${input.source}
Rating: ${input.rating}/5
Review:
${input.reviewText}
`.trim();

export const buildReplyPrompt = (input: {
  businessName: string;
  customerName?: string;
  rating: number;
  reviewText: string;
  classification: AIClassification;
  tone: ReplyTone;
}) => `
Draft a short public review reply for ${input.businessName}.
Tone: ${input.tone}
Customer name: ${input.customerName || "Customer"}
Rating: ${input.rating}/5
Sentiment: ${input.classification.sentiment}
Themes: ${input.classification.themes.join(", ")}
Urgency: ${input.classification.urgency}

Rules:
- Keep it professional and human.
- Do not sound robotic.
- Do not argue with the customer.
- Do not admit legal liability.
- Thank the customer.
- Acknowledge the issue if negative or mixed.
- Invite private contact where needed.
- Keep it short enough for Google reviews.

Review:
${input.reviewText}
`.trim();

export const weeklyReportPrompt = `
Create a weekly improvement report for a local business from classified reviews.
Include average rating, total reviews, positive/negative/neutral counts, top praise themes, top complaint themes, urgent reviews needing reply, repeated issues, recommended improvements, and a practical owner action list.
Be specific, operational, and concise. Do not invent facts not supported by the review data.
`.trim();

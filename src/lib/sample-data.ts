import { ReviewRecord } from "@/lib/review-contracts";

export const sampleReviews: ReviewRecord[] = [
  {
    id: "rev-001",
    businessId: "demo-business",
    locationId: "loc-001",
    customerName: "Maya Patel",
    rating: 2,
    reviewText: "The treatment was good, but I waited nearly 45 minutes and nobody explained the delay.",
    source: "Google",
    reviewDate: "2026-05-05T09:30:00.000Z",
    sentiment: "mixed",
    themes: ["waiting_time", "communication", "service_quality"],
    urgency: "medium",
    summary: "Good service was undermined by a long unexplained wait.",
    suggestedAction: "Review appointment buffers and ask reception to proactively update customers when delays happen.",
    replyStatus: "needs_review",
    aiReply:
      "Thank you for your feedback, Maya. We are glad the treatment itself was good, but we are sorry you were left waiting without a clear update. Please contact us directly so we can understand what happened and improve the experience.",
    createdAt: "2026-05-05T11:00:00.000Z",
    updatedAt: "2026-05-05T11:00:00.000Z"
  },
  {
    id: "rev-002",
    businessId: "demo-business",
    locationId: "loc-001",
    customerName: "Daniel Green",
    rating: 5,
    reviewText: "Lovely team, spotless place, and the booking reminder was really helpful.",
    source: "Google",
    reviewDate: "2026-05-07T14:15:00.000Z",
    sentiment: "positive",
    themes: ["staff_behaviour", "cleanliness", "communication"],
    urgency: "low",
    summary: "Customer praised the team, cleanliness, and helpful reminders.",
    suggestedAction: "Keep reinforcing the reminder workflow and mention the cleanliness praise to the team.",
    replyStatus: "approved",
    aiReply:
      "Thank you, Daniel. We really appreciate your kind review and are glad the team, cleanliness, and reminders all made the experience easier. We look forward to welcoming you again soon.",
    createdAt: "2026-05-07T15:00:00.000Z",
    updatedAt: "2026-05-07T15:00:00.000Z"
  },
  {
    id: "rev-003",
    businessId: "demo-business",
    locationId: "loc-001",
    customerName: "Leah Moore",
    rating: 1,
    reviewText: "My appointment was moved twice and then no one called me back. Really poor communication.",
    source: "Facebook",
    reviewDate: "2026-05-09T18:45:00.000Z",
    sentiment: "negative",
    themes: ["booking_issue", "communication"],
    urgency: "high",
    summary: "Repeated booking changes and no callback created a poor experience.",
    suggestedAction: "Contact the customer privately and audit the callback process for rescheduled appointments.",
    replyStatus: "needs_review",
    aiReply:
      "Thank you for sharing this, Leah. We are sorry your appointment changes and follow-up were not handled as they should have been. Please contact us directly so we can look into this properly and follow up with you.",
    createdAt: "2026-05-09T19:10:00.000Z",
    updatedAt: "2026-05-09T19:10:00.000Z"
  },
  {
    id: "rev-004",
    businessId: "demo-business",
    locationId: "loc-001",
    customerName: "Owen Brooks",
    rating: 4,
    reviewText: "Great service overall. It felt a bit pricey, but the staff were helpful and professional.",
    source: "Tripadvisor",
    reviewDate: "2026-05-10T12:00:00.000Z",
    sentiment: "mixed",
    themes: ["price", "staff_behaviour", "service_quality"],
    urgency: "low",
    summary: "Positive service and staff feedback with mild concern around price.",
    suggestedAction: "Highlight value clearly at checkout and keep the staff service standards visible.",
    replyStatus: "draft",
    aiReply:
      "Thank you, Owen. We are pleased the service and team stood out positively, and we appreciate your note on value. Your feedback helps us keep improving the full experience.",
    createdAt: "2026-05-10T12:30:00.000Z",
    updatedAt: "2026-05-10T12:30:00.000Z"
  }
];

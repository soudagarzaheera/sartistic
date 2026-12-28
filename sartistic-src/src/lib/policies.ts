/**
 * Single source of truth for customer policy wording. The Policies page, the
 * FAQs, the product page summary and checkout all read from here, so a policy
 * is only ever edited in one place.
 *
 * Bump POLICY_VERSION whenever the wording below changes: it is saved on each
 * order next to the time the customer agreed, and checkout asks anyone who
 * still has the previous wording open to refresh and agree again.
 */
export const POLICY_VERSION = "2026-12-26";
export const POLICY_UPDATED = "26 December 2026";

export const POLICIES_OUTDATED_MESSAGE =
  "Please refresh the page, then read and agree to our policies before placing your order.";

export type PolicyId =
  "made-to-order" | "dispatch" | "storage" | "returns" | "how-to-claim" | "cancellation";

export type PolicySection = {
  id: PolicyId;
  title: string;
  paragraphs?: string[];
  steps?: string[];
  /** Show our WhatsApp and email under the steps. */
  showContact?: boolean;
};

/** The unboxing video claims need; also shown where the video is uploaded. */
export const UNBOXING_VIDEO_STEP =
  "Record a clear, uncut unboxing video from the moment you open the outer package.";

export const POLICY_SECTIONS: PolicySection[] = [
  {
    id: "made-to-order",
    title: "Freshly Made to Order",
    paragraphs: [
      "We follow a made-to-order process rather than keeping pre-made inventory. Each batch is freshly mixed only after your order is placed, taking 1–2 days to dispatch for richer, longer-lasting stains.",
    ],
  },
  {
    id: "dispatch",
    title: "Dispatch Schedule",
    paragraphs: [
      "To maintain consistent freshness and on-time fulfillment, we dispatch orders twice a week — on Mondays and Thursdays.",
    ],
  },
  {
    id: "storage",
    title: "Storage & Freshness",
    paragraphs: [
      "For best results, move your cones straight to the freezer upon delivery to keep them fresh for 35-40 days. ",
    ],
  },
  {
    id: "returns",
    title: "Return, Refund & Replacement Policy",
    paragraphs: [
      "Because our mehndi cones are freshly made to order and are perishable/hygiene products, we do not accept returns or exchanges once an order is delivered.",
      "However, your trust and satisfaction matter to us. If your parcel arrives damaged, leaked, or with missing/wrong items, we will gladly issue a free replacement, store credit, or refund — no need to ship the product back!",
    ],
  },
  {
    id: "how-to-claim",
    title: "How to Claim",
    showContact: true,
    steps: [
      UNBOXING_VIDEO_STEP,
      "Share the video and photos with us on WhatsApp/Email within 24 hours of delivery.",
      "Once verified, we will process a refund for the affected cones or send replacements in our next scheduled dispatch batch (Monday or Thursday).",
    ],
  },
  {
    id: "cancellation",
    title: "Order Cancellation Policy",
    paragraphs: [
      "Orders can only be cancelled before we start preparing your fresh batch. Once dispatched, orders cannot be cancelled.",
    ],
  },
];

/** Short points shown under Add to Cart. */
export const POLICY_SUMMARY = [
  "Freshly made to order, dispatched every Monday & Thursday.",
  "Freeze on delivery to keep cones fresh for 3–6 months.",
  "No returns or exchanges. Damaged, leaked, missing or wrong items: share your unboxing video and photos within 24 hours of delivery.",
];

export type Faq = {
  q: string;
  /** Written answer, or the policy section that answers the question. */
  a: string | { policy: PolicyId };
  /** Also shown in the short FAQ on the homepage. */
  home?: boolean;
};

export const GENERAL_FAQS: Faq[] = [
  {
    q: "How should I prepare before applying Mehndi?",
    a: "Start with clean, dry skin free of oils or lotions. Always review the ingredient list and perform an appropriate patch test before use.",
    home: true,
  },
  {
    q: "Do you supply artists and studios?",
    a: "Yes. Our bundles are made for artists working through busy wedding and festive seasons. Contact us for larger quantities.",
    home: true,
  },
];

export const POLICY_FAQS: Faq[] = [
  { q: "Are your cones made fresh?", a: { policy: "made-to-order" } },
  { q: "When will my order be dispatched?", a: { policy: "dispatch" }, home: true },
  { q: "How should I store my cones?", a: { policy: "storage" } },
  {
    q: "What if I want a return, or there's a problem with my order?",
    a: { policy: "returns" },
    home: true,
  },
  { q: "How do I claim a replacement or refund?", a: { policy: "how-to-claim" } },
  { q: "Can I cancel my order?", a: { policy: "cancellation" } },
];

export const HOME_FAQS: Faq[] = [...GENERAL_FAQS, ...POLICY_FAQS].filter((f) => f.home);

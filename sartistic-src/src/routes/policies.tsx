import { createFileRoute } from "@tanstack/react-router";
import { PolicyPage } from "@/components/site/PolicyPage";
import { PolicyText } from "@/components/site/PolicyContent";
import { POLICY_SECTIONS, POLICY_UPDATED } from "@/lib/policies";

export const Route = createFileRoute("/policies")({
  head: () => ({
    meta: [
      { title: "Shipping, Returns & Policies | SARTISTIC Mehndi" },
      {
        name: "description",
        content:
          "Freshly made to order and dispatched every Monday and Thursday. Read SARTISTIC's dispatch, storage, return, refund, replacement and cancellation policies.",
      },
      { property: "og:title", content: "Shipping, Returns & Policies | SARTISTIC Mehndi" },
    ],
  }),
  component: Policies,
});

function Policies() {
  return (
    <PolicyPage
      eyebrow="Customer care"
      title="Shipping, Returns & Policies"
      updated={POLICY_UPDATED}
      intro={<p>Freshly Made. Just for You.</p>}
      sections={POLICY_SECTIONS.map((s) => ({
        id: s.id,
        title: s.title,
        body: <PolicyText section={s} />,
      }))}
    />
  );
}

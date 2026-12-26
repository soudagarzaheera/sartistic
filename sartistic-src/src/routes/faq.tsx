import { createFileRoute, Link } from "@tanstack/react-router";
import { FaqAccordion } from "@/components/site/PolicyContent";
import { GENERAL_FAQS, POLICY_FAQS } from "@/lib/policies";

export const Route = createFileRoute("/faq")({
  head: () => ({
    meta: [
      { title: "Frequently Asked Questions | SARTISTIC Mehndi" },
      {
        name: "description",
        content:
          "Answers about SARTISTIC Mehndi: application, dispatch days, storing your cones, refunds, replacements and cancellations.",
      },
      { property: "og:title", content: "Frequently Asked Questions | SARTISTIC Mehndi" },
    ],
  }),
  component: FaqPage,
});

function FaqPage() {
  return (
    <div className="mx-auto max-w-3xl px-5 py-16 md:py-20 lg:px-10">
      <p className="eyebrow">Questions</p>
      <h1 className="mt-4 text-[clamp(2.25rem,5vw,3.75rem)] leading-[1.05]">Frequently Asked</h1>

      <h2 className="mt-14 text-2xl text-brand md:text-3xl">Orders &amp; Policies</h2>
      <FaqAccordion faqs={POLICY_FAQS} className="mt-4" />

      <h2 className="mt-14 text-2xl text-brand md:text-3xl">Our Mehndi</h2>
      <FaqAccordion faqs={GENERAL_FAQS} className="mt-4" />

      <p className="mt-12 text-sm text-muted-foreground">
        Still have a question?{" "}
        <Link to="/contact" className="underline underline-offset-4 hover:text-accent">
          Contact us
        </Link>
        .
      </p>
    </div>
  );
}

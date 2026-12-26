import { Link } from "@tanstack/react-router";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { CONTACT_EMAIL, CONTACT_EMAIL_LINK, WHATSAPP_LINK, WHATSAPP_NUMBER } from "@/lib/contact";
import { POLICY_SECTIONS, POLICY_SUMMARY, type Faq, type PolicySection } from "@/lib/policies";

/** A policy section's wording: paragraphs, then numbered steps. */
export function PolicyText({ section }: { section: PolicySection }) {
  return (
    <>
      {section.paragraphs?.map((p) => (
        <p key={p}>{p}</p>
      ))}
      {section.steps && (
        <ol className="list-decimal space-y-2 pl-5">
          {section.steps.map((s) => (
            <li key={s} className="pl-1">
              {s}
            </li>
          ))}
        </ol>
      )}
      {section.showContact && (
        <p>
          WhatsApp:{" "}
          <a
            href={WHATSAPP_LINK}
            target="_blank"
            rel="noreferrer"
            className="text-brand underline underline-offset-4 hover:text-accent"
          >
            {WHATSAPP_NUMBER}
          </a>
          <br />
          Email:{" "}
          <a
            href={CONTACT_EMAIL_LINK}
            className="text-brand underline underline-offset-4 hover:text-accent"
          >
            {CONTACT_EMAIL}
          </a>
        </p>
      )}
    </>
  );
}

/** Expandable questions, used on the FAQ page and the homepage. */
export function FaqAccordion({ faqs, className }: { faqs: Faq[]; className?: string }) {
  return (
    <Accordion type="single" collapsible className={className}>
      {faqs.map((f) => (
        <AccordionItem key={f.q} value={f.q}>
          <AccordionTrigger className="gap-4 text-left font-display text-xl">
            {f.q}
          </AccordionTrigger>
          <AccordionContent className="space-y-3 leading-relaxed text-muted-foreground">
            <FaqAnswer answer={f.a} />
          </AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}

function FaqAnswer({ answer }: { answer: Faq["a"] }) {
  if (typeof answer === "string") return <p>{answer}</p>;
  const section = POLICY_SECTIONS.find((s) => s.id === answer.policy);
  if (!section) return null;
  return (
    <>
      <PolicyText section={section} />
      <p>
        <Link
          to="/policies"
          hash={section.id}
          className="text-brand underline underline-offset-4 hover:text-accent"
        >
          Read the full policy
        </Link>
      </p>
    </>
  );
}

/** Short policy summary shown below Add to Cart. */
export function PolicySummary() {
  return (
    <section aria-label="Policy summary" className="mt-6 border-l-2 border-brand bg-card px-5 py-4">
      <h2 className="font-display text-xl text-brand">Freshly Made. Just for You.</h2>
      <ul className="mt-2 space-y-1.5 text-sm leading-relaxed text-muted-foreground">
        {POLICY_SUMMARY.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ul>
      <Link
        to="/policies"
        className="mt-3 inline-block text-sm text-brand underline underline-offset-4 hover:text-accent"
      >
        Shipping, Returns &amp; Policies
      </Link>
    </section>
  );
}

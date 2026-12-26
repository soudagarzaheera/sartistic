import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useState } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatPrice } from "@/lib/format";
import { useCart } from "@/hooks/useCart";
import { useAuth } from "@/hooks/useAuth";
import {
  createCheckoutOrder,
  createCodOrder,
  verifyCheckoutPayment,
} from "@/lib/checkout.functions";
import { POLICY_VERSION } from "@/lib/policies";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/checkout")({
  head: () => ({
    meta: [
      { title: "Secure Checkout | SARTISTIC" },
      { name: "description", content: "Complete your SARTISTIC order with secure payment." },
      { property: "og:title", content: "Secure Checkout | SARTISTIC" },
      { property: "og:description", content: "Complete your order securely." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Checkout,
});

const formSchema = z.object({
  full_name: z.string().trim().min(1, "Please enter your full name").max(100),
  email: z.string().trim().email("Enter a valid email address").max(255),
  phone: z.string().trim().min(6, "Enter a valid phone number").max(20),
  address: z.string().trim().min(1, "Please enter your address").max(300),
  address_line_2: z.string().trim().max(200).optional().or(z.literal("")),
  city: z.string().trim().min(1, "Please enter your city").max(100),
  state: z.string().trim().min(1, "Please enter your state").max(100),
  postal_code: z.string().trim().min(4, "Enter a valid PIN code").max(12),
});

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

function loadRazorpay() {
  return new Promise<boolean>((resolve) => {
    if (window.Razorpay) return resolve(true);
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

type PaymentMethod = "razorpay" | "cod";

/**
 * Random v4 UUID. crypto.randomUUID() only exists on HTTPS/localhost, so on
 * plain-http origins (e.g. testing via a LAN IP) fall back to getRandomValues,
 * which is available everywhere.
 */
function newCheckoutKey(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

function Checkout() {
  const navigate = useNavigate();
  const { items, subtotal, clear } = useCart();
  const { user, loading } = useAuth();
  const createOrder = useServerFn(createCheckoutOrder);
  const verifyPayment = useServerFn(verifyCheckoutPayment);
  const placeCodOrder = useServerFn(createCodOrder);

  const [coupon, setCoupon] = useState("");
  const [busy, setBusy] = useState(false);
  const [method, setMethod] = useState<PaymentMethod>("razorpay");
  const [policiesAgreed, setPoliciesAgreed] = useState(false);

  // One key per checkout attempt: resending the same COD request (double
  // click, retry after a timeout) returns the same order instead of a new one.
  // A different cart or coupon is a different order, so it gets a new key.
  const cartSignature = useMemo(
    () => JSON.stringify([items.map((i) => [i.productId, i.variantId, i.quantity]), coupon.trim()]),
    [items, coupon],
  );
  const [checkoutKey, setCheckoutKey] = useState(newCheckoutKey);
  useEffect(() => {
    setCheckoutKey(newCheckoutKey());
  }, [cartSignature]);

  useEffect(() => {
    if (!loading && !user) void navigate({ to: "/auth" });
  }, [user, loading, navigate]);

  const shipping = subtotal >= 999 || subtotal === 0 ? 0 :40;

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (items.length === 0) {
      toast.error("Your cart is empty");
      return;
    }
    const parsed = formSchema.safeParse(Object.fromEntries(new FormData(event.currentTarget)));
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Please check your details");
      return;
    }

    // The checkbox is `required`, so the browser normally stops here first; the
    // server also refuses any order without the agreement.
    if (!policiesAgreed) {
      toast.error("Please read and agree to our policies to continue");
      return;
    }

    if (busy) return;
    setBusy(true);
    try {
      const fullAddress = [parsed.data.address, parsed.data.address_line_2]
        .filter(Boolean)
        .join(", ");

      const orderInput = {
        items: items.map((i) => ({
          productId: i.productId,
          variantId: i.variantId,
          quantity: i.quantity,
        })),
        shipping: {
          full_name: parsed.data.full_name,
          email: parsed.data.email,
          phone: parsed.data.phone,
          address: fullAddress,
          city: parsed.data.city,
          state: parsed.data.state,
          postal_code: parsed.data.postal_code,
          country: "India",
        },
        couponCode: coupon.trim() ? coupon.trim() : null,
        policiesVersion: POLICY_VERSION,
      };

      if (method === "cod") {
        // Cash on Delivery: no Razorpay at all — the server creates and
        // confirms the order, and payment is collected by the courier.
        const codOrder = await placeCodOrder({ data: { ...orderInput, checkoutKey } });
        toast.success(`Order ${codOrder.orderNumber} placed`);
        clear();
        void navigate({
          to: "/account/orders/$id",
          params: { id: codOrder.orderId },
          search: { placed: true },
          replace: true,
        });
        return;
      }

      const order = await createOrder({ data: orderInput });

      if (order.paymentUnavailable || !order.razorpay) {
        toast.error(
          "Online payment isn't switched on yet. Your order was saved as pending — our team will be in touch.",
        );
        clear();
        void navigate({ to: "/account/orders" });
        return;
      }

      const ready = await loadRazorpay();
      if (!ready) {
        toast.error("The payment window couldn't load. Please check your connection.");
        return;
      }

      const razorpay = new window.Razorpay!({
        key: order.razorpay.keyId,
        amount: Math.round(order.amount * 100),
        currency: "INR",
        name: "SARTISTIC",
        description: `Order ${order.orderNumber}`,
        order_id: order.razorpay.orderId,
        prefill: {
          name: parsed.data.full_name,
          email: parsed.data.email,
          contact: parsed.data.phone,
        },
        theme: { color: "#6b4226" },
        modal: {
          // Closing the window doesn't prove the payment failed (UPI/bank
          // flows can complete afterwards), so the order stays pending and the
          // Razorpay webhook records the real outcome.
          ondismiss: () => {
            toast(
              "Payment window closed. If you completed the payment, it will be confirmed automatically in My Account → Orders.",
            );
          },
        },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            await verifyPayment({
              data: {
                orderId: order.orderId,
                razorpayOrderId: response.razorpay_order_id,
                razorpayPaymentId: response.razorpay_payment_id,
                razorpaySignature: response.razorpay_signature,
              },
            });
            toast.success("Payment received. Thank you!");
          } catch (error) {
            // Razorpay reported success, so the money may well have been taken:
            // still take the customer to their order, where the status is read
            // from the database and the webhook can confirm it shortly.
            toast.error(
              error instanceof Error ? error.message : "We couldn't confirm your payment yet.",
            );
          }
          clear();
          void navigate({
            to: "/account/orders/$id",
            params: { id: order.orderId },
            search: { placed: true },
          });
        },
      });
      razorpay.open();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Something went wrong at checkout.");
    } finally {
      setBusy(false);
    }
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-2xl px-5 py-32 text-center">
        <h1 className="text-4xl">Nothing to check out</h1>
        <p className="mt-3 text-muted-foreground">Add something beautiful to your cart first.</p>
        <Button asChild className="mt-8 rounded-none">
          <Link to="/shop">Shop Mehndi</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1400px] px-5 py-16 lg:px-10">
      <p className="eyebrow">Checkout</p>
      <h1 className="mt-3 text-4xl md:text-5xl">Shipping &amp; Payment</h1>

      <form onSubmit={submit} className="mt-12 grid gap-12 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Full name" name="full_name" required />
            <Field label="Email" name="email" type="email" required defaultValue={user?.email} />
            <Field label="Phone" name="phone" required />
            <Field label="PIN code" name="postal_code" required />
          </div>
          <Field label="Address" name="address" required />
          <Field label="Apartment / Area (optional)" name="address_line_2" />
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="City" name="city" required />
            <Field label="State" name="state" required />
          </div>
        </div>

        <aside className="h-fit border border-border bg-card p-8">
          <p className="eyebrow">Order summary</p>
          <ul className="mt-6 space-y-4">
            {items.map((item) => (
              <li key={`${item.productId}-${item.variantId}`} className="flex gap-3 text-sm">
                <img src={item.imageUrl} alt="" className="size-14 bg-secondary object-cover" />
                <div className="flex-1">
                  <p>{item.name}</p>
                  <p className="text-muted-foreground">
                    {item.variantName ? `${item.variantName} · ` : ""}Qty {item.quantity}
                  </p>
                </div>
                <span>{formatPrice(item.price * item.quantity)}</span>
              </li>
            ))}
          </ul>

          <div className="mt-6 flex gap-2">
            <Input
              value={coupon}
              onChange={(e) => setCoupon(e.target.value.toUpperCase())}
              placeholder="Coupon code"
              className="rounded-none"
            />
          </div>

          <dl className="mt-6 space-y-3 border-t border-border pt-4 text-sm">
            <Row label="Subtotal" value={formatPrice(subtotal)} />
            <Row label="Shipping" value={shipping ? formatPrice(shipping) : "Free"} />
          </dl>
          <div className="mt-4 flex items-center justify-between border-t border-border pt-4">
            <span className="eyebrow">Total</span>
            <span className="font-display text-2xl">{formatPrice(subtotal + shipping)}</span>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Coupon discounts are applied and verified securely when your order is created.
          </p>

          <fieldset className="mt-6 border-t border-border pt-5">
            <legend className="eyebrow float-left w-full">Payment method</legend>
            <div role="radiogroup" className="clear-both space-y-2 pt-3">
              <PaymentOption
                value="razorpay"
                selected={method}
                onSelect={setMethod}
                title="Pay Online"
                body="UPI, cards, net banking and wallets via Razorpay."
              />
              <PaymentOption
                value="cod"
                selected={method}
                onSelect={setMethod}
                title="Cash on Delivery"
                body="Pay in cash or UPI to the courier when your order is delivered."
              />
            </div>
          </fieldset>

          <label className="mt-6 flex cursor-pointer gap-3 border-t border-border pt-5 text-sm leading-relaxed">
            <input
              type="checkbox"
              name="policies_agreed"
              required
              checked={policiesAgreed}
              onChange={(e) => setPoliciesAgreed(e.target.checked)}
              className="mt-1 size-4 shrink-0 accent-brand"
            />
            <span>
              I have read and agree to the{" "}
              <Link
                to="/policies"
                target="_blank"
                className="text-brand underline underline-offset-4 hover:text-accent"
              >
                Shipping, Returns &amp; Policies
              </Link>
              , including the return, refund, replacement and cancellation policies.
            </span>
          </label>

          <Button type="submit" disabled={busy} className="mt-6 h-12 w-full rounded-none">
            {method === "cod"
              ? busy
                ? "Placing order…"
                : "Place Order"
              : busy
                ? "Preparing payment…"
                : "Pay Securely"}
          </Button>
          {method === "cod" && (
            <p className="mt-3 text-xs text-muted-foreground">
              Nothing is charged now. The final amount shown on your order confirmation is payable
              at the time of delivery.
            </p>
          )}
        </aside>
      </form>
    </div>
  );
}

function Field({
  label,
  name,
  type = "text",
  required,
  defaultValue,
}: {
  label: string;
  name: string;
  type?: string;
  required?: boolean;
  defaultValue?: string | undefined;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={name}>{label}</Label>
      <Input
        id={name}
        name={name}
        type={type}
        required={required}
        defaultValue={defaultValue ?? ""}
        className="rounded-none"
      />
    </div>
  );
}

function PaymentOption({
  value,
  selected,
  onSelect,
  title,
  body,
}: {
  value: PaymentMethod;
  selected: PaymentMethod;
  onSelect: (value: PaymentMethod) => void;
  title: string;
  body: string;
}) {
  const active = value === selected;
  return (
    <label
      className={cn(
        "flex cursor-pointer gap-3 border p-4 transition-colors",
        active ? "border-foreground bg-background" : "border-border hover:border-foreground/40",
      )}
    >
      <input
        type="radio"
        name="payment_method"
        value={value}
        checked={active}
        onChange={() => onSelect(value)}
        className="mt-1 size-4 accent-accent"
      />
      <span>
        <span className="block text-sm font-medium">{title}</span>
        <span className="mt-0.5 block text-xs text-muted-foreground">{body}</span>
      </span>
    </label>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

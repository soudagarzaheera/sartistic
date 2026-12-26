import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, ImagePlus, Loader2, Video, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { useAuth } from "@/hooks/useAuth";
import { formatPrice } from "@/lib/format";
import { whatsappMessageLink } from "@/lib/contact";
import { UNBOXING_VIDEO_STEP } from "@/lib/policies";
import { createRefundRequest } from "@/lib/returns.functions";
import {
  EVIDENCE_BUCKET,
  formatIstDateTime,
  formatRemaining,
  itemRefundAmount,
  MAX_EVIDENCE_IMAGES,
  REFUND_REASONS,
  REFUND_STATUS_LABELS,
  refundProblem,
  requestWindow,
  type RefundStatus,
  type RequestWindow,
} from "@/lib/returns";
import {
  ACCEPT_ATTR,
  extensionFor,
  MAX_VIDEO_MB,
  optimizeImage,
  uploadVideo,
  validateImage,
  validateVideo,
  VIDEO_ACCEPT_ATTR,
} from "@/lib/upload";
import { cn } from "@/lib/utils";

/**
 * Customer refund requests on the order page.
 *
 * Returns are temporarily hidden from customers. The return backend (tables,
 * server functions, admin page) is untouched; this component simply no longer
 * offers or displays it. Refund requests use the existing createRefundRequest
 * server function and the existing evidence bucket. An unboxing video and at
 * least one photo are required, here and on the server.
 */

type Order = Tables<"orders"> & { order_items: Tables<"order_items">[] };
type Item = Tables<"order_items">;
type RefundReason = (typeof REFUND_REASONS)[number];

// Customers can read only these columns (internal admin remarks are excluded).
const REFUND_COLUMNS =
  "id, order_item_id, quantity, reason, status, customer_message, requested_amount, approved_amount, refunded_at, created_at";

// "Returned item" only makes sense alongside a return, which isn't offered for now.
const CUSTOMER_REFUND_REASONS = REFUND_REASONS.filter((r) => r !== "Returned item");

const POLICY_NOTE =
  "Refund requests are subject to review. Please attach your unboxing video and clear photographs of the product so our team can assess your request. Refunds will be processed after verification and approval.";

/** Refund-only wording for the delivery window (the shared copy mentions returns). */
function refundWindowMessage(w: RequestWindow): string | null {
  switch (w.state) {
    case "open":
      return null;
    case "expired":
      return "Sorry, the 24-hour refund request window has expired.";
    case "not_delivered":
      return "A refund can be requested once your order has been delivered.";
    case "no_delivery_date":
      return "We don't have a confirmed delivery date for this order yet, so a refund can't be requested online. Please contact us and we'll help.";
    case "closed":
      return "This order is closed, so a refund can't be requested.";
  }
}

/** Re-renders every 30 s so the countdown and the cut-off stay current. */
function useNow(intervalMs = 30_000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

function tone(status: string) {
  if (["approved", "refunded"].includes(status)) return "good";
  if (status === "rejected") return "bad";
  return "neutral";
}

function Pill({ status, label }: { status: string; label: string }) {
  const t = tone(status);
  return (
    <span
      className={cn(
        "inline-block border px-2 py-0.5 text-[0.65rem] tracking-[0.14em] whitespace-nowrap uppercase",
        t === "good" && "border-[#5E7D61]/40 bg-[#5E7D61]/10 text-[#3f5a42] dark:text-[#a9c7ab]",
        t === "bad" && "border-destructive/30 bg-destructive/10 text-destructive",
        t === "neutral" && "border-border bg-secondary text-muted-foreground",
      )}
    >
      {label}
    </span>
  );
}

export function ReturnsRefunds({ order }: { order: Order }) {
  const now = useNow();
  const [formOpen, setFormOpen] = useState(false);

  const refunds = useQuery({
    queryKey: ["order-refund-requests", order.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("refund_requests")
        .select(REFUND_COLUMNS)
        .eq("order_id", order.id);
      if (error) throw error;
      return data ?? [];
    },
  });

  const win = requestWindow(order, now);
  const windowIssue = refundWindowMessage(win);
  const refundIssue = windowIssue ?? refundProblem(order, win);
  const open = win.state === "open";
  const existing = refunds.data ?? [];
  const requestable = order.order_items.filter(
    (item) => !existing.some((r) => r.order_item_id === item.id),
  );
  const canRequest = !refundIssue && !refunds.isLoading && requestable.length > 0;

  // Nothing to show before delivery unless refund requests already exist.
  if (win.state === "not_delivered" && existing.length === 0) {
    return (
      <div className="mt-10 border border-border px-5 py-6 sm:px-8">
        <p className="eyebrow">Refunds</p>
        <p className="mt-3 text-sm text-muted-foreground">{refundIssue}</p>
        <PolicyLink />
      </div>
    );
  }

  return (
    <div className="mt-10 border border-border px-5 py-8 sm:px-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <p className="eyebrow">Refunds</p>
        {canRequest && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-none"
            onClick={() => setFormOpen(true)}
          >
            Request Refund
          </Button>
        )}
      </div>

      <dl className="mt-6 grid gap-x-8 gap-y-5 text-sm sm:grid-cols-3">
        <Fact
          label="Delivered"
          value={
            "deliveredAt" in win ? `${formatIstDateTime(win.deliveredAt)} IST` : "Not available"
          }
        />
        <Fact
          label="Refund eligibility"
          value={refundIssue ? "Not eligible" : "Eligible"}
          ok={!refundIssue}
        />
        <Fact
          label="Time remaining"
          value={
            win.state === "open"
              ? `${formatRemaining(win.remainingMs)}`
              : win.state === "expired"
                ? "Window closed"
                : "—"
          }
          hint={
            "endsAt" in win
              ? `${open ? "Until" : "Closed"} ${formatIstDateTime(win.endsAt)} IST`
              : undefined
          }
        />
      </dl>

      {refundIssue && (
        <p
          role="status"
          className={cn(
            "mt-6 border-l-2 pl-4 text-sm",
            win.state === "expired" ? "border-destructive" : "border-border text-muted-foreground",
          )}
        >
          {refundIssue}
        </p>
      )}

      {!refundIssue && (
        <p className="mt-6 border-l-2 border-accent/60 pl-4 text-sm text-muted-foreground">
          {POLICY_NOTE}
        </p>
      )}

      {existing.length > 0 && (
        <ul className="mt-8 divide-y divide-border border-y border-border">
          {order.order_items.map((item) => {
            const ref = existing.find((r) => r.order_item_id === item.id);
            if (!ref) return null;
            return (
              <li key={item.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start">
                <ItemLabel item={item} />
                <div className="text-sm sm:w-72">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-muted-foreground">Refund</span>
                    <Pill
                      status={ref.status}
                      label={REFUND_STATUS_LABELS[ref.status as RefundStatus] ?? ref.status}
                    />
                  </div>
                  {ref.status === "refunded" && ref.approved_amount && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {formatPrice(ref.approved_amount)} refunded to your original payment method
                    </p>
                  )}
                  {ref.customer_message && (
                    <p className="mt-1 text-xs text-muted-foreground">“{ref.customer_message}”</p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <PolicyLink />

      {formOpen && (
        <RefundDialog order={order} items={requestable} onClose={() => setFormOpen(false)} />
      )}
    </div>
  );
}

function ItemLabel({ item }: { item: Item }) {
  return (
    <div className="flex flex-1 items-center gap-3 text-sm">
      {item.image_url && (
        <img src={item.image_url} alt="" className="size-12 bg-secondary object-cover" />
      )}
      <div>
        <p>{item.product_name}</p>
        <p className="text-muted-foreground">
          {item.variant_name ? `${item.variant_name} · ` : ""}Qty {item.quantity}
        </p>
      </div>
    </div>
  );
}

function Fact({
  label,
  value,
  hint,
  ok,
}: {
  label: string;
  value: string;
  hint?: string | undefined;
  ok?: boolean;
}) {
  return (
    <div>
      <dt className="text-xs tracking-[0.14em] text-muted-foreground uppercase">{label}</dt>
      <dd className={cn("mt-1", ok === true && "text-[#3f5a42] dark:text-[#a9c7ab]")}>{value}</dd>
      {hint && <dd className="mt-0.5 text-xs text-muted-foreground">{hint}</dd>}
    </div>
  );
}

function PolicyLink() {
  return (
    <p className="mt-6 text-xs text-muted-foreground">
      Read our{" "}
      <Link
        to="/policies"
        hash="returns"
        className="underline underline-offset-4 hover:text-accent"
      >
        Return, Refund &amp; Replacement Policy
      </Link>
      .
    </p>
  );
}

type Photo = { path: string; preview: string };

function RefundDialog({
  order,
  items,
  onClose,
}: {
  order: Order;
  items: Item[];
  onClose: () => void;
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const submitRefund = useServerFn(createRefundRequest);

  const [itemId, setItemId] = useState(items.length === 1 ? items[0]!.id : "");
  const item = items.find((i) => i.id === itemId);
  const [quantity, setQuantity] = useState(1);
  const [reason, setReason] = useState<RefundReason | "">("");
  const [details, setDetails] = useState("");
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [uploading, setUploading] = useState(false);
  const [video, setVideo] = useState<{ path: string; name: string } | null>(null);
  const [videoProgress, setVideoProgress] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  // Default to the full quantity whenever the chosen item changes.
  useEffect(() => {
    if (item) setQuantity(item.quantity);
  }, [item]);

  // Free the local previews when the dialog closes.
  const previews = useRef<string[]>([]);
  useEffect(() => () => previews.current.forEach((u) => URL.revokeObjectURL(u)), []);

  // Stop a video upload that's still running when the dialog closes.
  const videoUpload = useRef<AbortController | null>(null);
  useEffect(() => () => videoUpload.current?.abort(), []);

  async function addVideo(file: File | undefined) {
    if (!file || !user) return;
    const problem = validateVideo(file);
    if (problem) {
      toast.error(problem);
      return;
    }
    const controller = new AbortController();
    videoUpload.current = controller;
    setVideoProgress(0);
    try {
      const path = await uploadVideo(
        EVIDENCE_BUCKET,
        user.id,
        file,
        setVideoProgress,
        controller.signal,
      );
      setVideo({ path, name: file.name });
    } catch (error) {
      if (!controller.signal.aborted) {
        toast.error(error instanceof Error ? error.message : "Couldn't upload your video.");
      }
    } finally {
      setVideoProgress(null);
    }
  }

  async function addPhotos(files: FileList | null) {
    if (!files?.length || !user) return;
    const room = MAX_EVIDENCE_IMAGES - photos.length;
    const chosen = Array.from(files).slice(0, room);
    if (files.length > room) toast.error(`You can attach up to ${MAX_EVIDENCE_IMAGES} photos.`);
    setUploading(true);
    try {
      for (const original of chosen) {
        const problem = validateImage(original);
        if (problem) {
          toast.error(problem);
          continue;
        }
        const file = await optimizeImage(original);
        const path = `${user.id}/${crypto.randomUUID()}.${extensionFor(file)}`;
        const { error } = await supabase.storage
          .from(EVIDENCE_BUCKET)
          .upload(path, file, { contentType: file.type, upsert: false });
        if (error) {
          toast.error(`Couldn't upload ${original.name}. Please try again.`);
          continue;
        }
        const preview = URL.createObjectURL(file);
        previews.current.push(preview);
        setPhotos((prev) => [...prev, { path, preview }]);
      }
    } finally {
      setUploading(false);
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!item) {
      toast.error("Please choose the item you'd like a refund for.");
      return;
    }
    if (!reason) {
      toast.error("Please choose a reason.");
      return;
    }
    if (reason === "Other" && !details.trim()) {
      toast.error("Please tell us a little more.");
      return;
    }
    if (!video) {
      toast.error("Please attach your unboxing video.");
      return;
    }
    if (photos.length === 0) {
      toast.error("Please attach at least one photograph of the product.");
      return;
    }
    setBusy(true);
    try {
      // The server re-validates everything, including the reason and the window.
      await submitRefund({
        data: {
          orderId: order.id,
          orderItemId: item.id,
          quantity,
          reason,
          details: details.trim(),
          imagePaths: photos.map((p) => p.path),
          videoPath: video.path,
        },
      });
      void queryClient.invalidateQueries({ queryKey: ["order-refund-requests", order.id] });
      setSubmitted(true);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Something went wrong. Please try again.",
      );
      void queryClient.invalidateQueries({ queryKey: ["order-refund-requests", order.id] });
    } finally {
      setBusy(false);
    }
  }

  if (submitted) {
    const whatsapp = whatsappMessageLink([
      "New refund request from the SARTISTIC website",
      `Order: ${order.order_number}`,
      `Name: ${order.shipping_name}`,
      `Phone: ${order.shipping_phone}`,
      item && `Item: ${item.product_name}${item.variant_name ? ` (${item.variant_name})` : ""}`,
      `Quantity: ${quantity}`,
      `Reason: ${reason}`,
      details.trim() && `Details: ${details.trim()}`,
      "Video and photos are attached to the request on the website.",
    ]);
    return (
      <Dialog open onOpenChange={(o) => !o && onClose()}>
        <DialogContent className="rounded-none sm:max-w-lg">
          <DialogHeader className="items-center text-center">
            <CheckCircle2 className="size-10 text-[#5E7D61]" aria-hidden />
            <DialogTitle className="font-display text-2xl font-normal">
              Refund request submitted
            </DialogTitle>
            <DialogDescription>
              Thank you. We've received your refund request for {item?.product_name} (order{" "}
              {order.order_number}). Our team will review your video and photographs and update the
              status on this page. Refunds are processed only after verification and approval.
              Please also send us the details on WhatsApp so we see your request sooner.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="sm:justify-center">
            <Button type="button" variant="outline" className="rounded-none" onClick={onClose}>
              Done
            </Button>
            <Button asChild className="rounded-none">
              <a href={whatsapp} target="_blank" rel="noreferrer">
                Send details on WhatsApp
              </a>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  const estimate = item ? itemRefundAmount(item, order, quantity) : null;
  const missingPhotos = photos.length === 0;

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-none sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl font-normal">Request a refund</DialogTitle>
          <DialogDescription>Order {order.order_number}</DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-5 text-sm">
          <p className="border-l-2 border-accent/60 pl-3 text-xs text-muted-foreground">
            {POLICY_NOTE}
          </p>

          <label className="block">
            <span className="text-muted-foreground">Item</span>
            <select
              required
              value={itemId}
              onChange={(e) => setItemId(e.target.value)}
              className="mt-1 h-10 w-full border border-input bg-background px-3"
            >
              {items.length > 1 && <option value="">Choose an item</option>}
              {items.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.product_name}
                  {i.variant_name ? ` · ${i.variant_name}` : ""} (Qty {i.quantity})
                </option>
              ))}
            </select>
          </label>

          {item && item.quantity > 1 && (
            <label className="block">
              <span className="text-muted-foreground">Quantity</span>
              <select
                value={quantity}
                onChange={(e) => setQuantity(Number(e.target.value))}
                className="mt-1 h-10 w-full border border-input bg-background px-3"
              >
                {Array.from({ length: item.quantity }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="block">
            <span className="text-muted-foreground">Reason for refund</span>
            <select
              required
              value={reason}
              onChange={(e) => setReason(e.target.value as RefundReason | "")}
              className="mt-1 h-10 w-full border border-input bg-background px-3"
            >
              <option value="">Choose a reason</option>
              {CUSTOMER_REFUND_REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="text-muted-foreground">
              Details {reason === "Other" ? "" : "(optional)"}
            </span>
            <Textarea
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              maxLength={1000}
              rows={4}
              placeholder="Tell us what's wrong with the product"
              className="mt-1 rounded-none"
            />
          </label>

          <div>
            <p className="text-muted-foreground">
              Unboxing video <span className="text-destructive">*</span>{" "}
              <span className="text-xs">(required, up to {MAX_VIDEO_MB} MB)</span>
            </p>
            {video ? (
              <div className="mt-2 flex items-center gap-3 border border-border px-3 py-2">
                <Video className="size-4 shrink-0" aria-hidden />
                <span className="min-w-0 flex-1 truncate">{video.name}</span>
                <button
                  type="button"
                  aria-label="Remove video"
                  onClick={() => setVideo(null)}
                  className="grid size-8 shrink-0 place-items-center hover:text-accent"
                >
                  <X className="size-4" />
                </button>
              </div>
            ) : videoProgress !== null ? (
              <div className="mt-2 flex items-center gap-3 border border-border px-3 py-2">
                <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden />
                <span className="flex-1">Uploading video… {videoProgress}%</span>
                <button
                  type="button"
                  onClick={() => videoUpload.current?.abort()}
                  className="text-xs underline underline-offset-4 hover:text-accent"
                >
                  Cancel upload
                </button>
              </div>
            ) : (
              <label className="mt-2 flex cursor-pointer items-center justify-center gap-2 border border-dashed border-border px-3 py-4 text-muted-foreground focus-within:border-accent hover:border-accent">
                <Video className="size-5" aria-hidden />
                Add video
                <input
                  type="file"
                  accept={VIDEO_ACCEPT_ATTR}
                  className="sr-only"
                  onChange={(e) => {
                    void addVideo(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
              </label>
            )}
            <p className="mt-2 text-xs text-muted-foreground">
              {UNBOXING_VIDEO_STEP} If your video is over {MAX_VIDEO_MB} MB,{" "}
              <Link
                to="/contact"
                target="_blank"
                className="underline underline-offset-4 hover:text-accent"
              >
                contact us
              </Link>{" "}
              within the same 24 hours.
            </p>
          </div>

          <div>
            <p className="text-muted-foreground">
              Photographs of the product <span className="text-destructive">*</span>{" "}
              <span className="text-xs">(required, up to {MAX_EVIDENCE_IMAGES})</span>
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {photos.map((p, i) => (
                <div key={p.path} className="relative">
                  <img
                    src={p.preview}
                    alt={`Your photo ${i + 1}`}
                    className="size-20 border border-border object-cover"
                  />
                  <button
                    type="button"
                    aria-label={`Remove photo ${i + 1}`}
                    onClick={() => setPhotos((prev) => prev.filter((x) => x.path !== p.path))}
                    className="absolute -top-2 -right-2 grid size-6 place-items-center rounded-full bg-foreground text-background"
                  >
                    <X className="size-3" />
                  </button>
                </div>
              ))}
              {photos.length < MAX_EVIDENCE_IMAGES && (
                <label className="flex size-20 cursor-pointer flex-col items-center justify-center gap-1 border border-dashed border-border text-xs text-muted-foreground hover:border-accent">
                  {uploading ? (
                    <Loader2 className="size-5 animate-spin" />
                  ) : (
                    <ImagePlus className="size-5" />
                  )}
                  {uploading ? "Uploading" : "Add"}
                  <input
                    type="file"
                    accept={ACCEPT_ATTR}
                    multiple
                    className="sr-only"
                    disabled={uploading}
                    onChange={(e) => {
                      void addPhotos(e.target.files);
                      e.target.value = "";
                    }}
                  />
                </label>
              )}
            </div>
            {missingPhotos && (
              <p className="mt-2 text-xs text-muted-foreground">
                Attach at least one clear photo of the product you received, showing the issue.
              </p>
            )}
          </div>

          {estimate !== null && (
            <p className="text-xs text-muted-foreground">
              Estimated refund: {formatPrice(estimate)}. The final amount is confirmed after review
              and is paid to your original payment method
              {order.payment_method === "cod"
                ? " (for Cash on Delivery, we'll contact you to arrange a bank or UPI transfer)"
                : ""}
              .
            </p>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="rounded-none"
              disabled={busy}
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              className="rounded-none"
              disabled={
                busy ||
                uploading ||
                videoProgress !== null ||
                !video ||
                missingPhotos ||
                !item ||
                !reason
              }
            >
              {busy ? "Submitting…" : "Submit refund request"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

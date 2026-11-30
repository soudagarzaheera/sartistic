import { createFileRoute, redirect } from "@tanstack/react-router";

/**
 * Returns are temporarily not offered to customers. This route is kept (so
 * old links and bookmarks still work) and sends visitors to the Refund Policy.
 * The previous Return Policy page is in git history if returns are re-enabled.
 */
export const Route = createFileRoute("/return-policy")({
  beforeLoad: () => {
    throw redirect({ to: "/refund-policy", replace: true });
  },
});

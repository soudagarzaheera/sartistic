import { createFileRoute, redirect } from "@tanstack/react-router";

/** Old address, kept so existing links and bookmarks reach the Policies page. */
export const Route = createFileRoute("/return-policy")({
  beforeLoad: () => {
    throw redirect({ to: "/policies", hash: "returns", replace: true });
  },
});

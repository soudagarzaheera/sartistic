import { createFileRoute, redirect } from "@tanstack/react-router";

/**
 * Collections were removed from the admin: categories are the single way to
 * group products (the storefront's /collections pages show categories). The
 * collections tables are left untouched in the database. This route is kept so
 * old bookmarks land on the Categories page.
 */
export const Route = createFileRoute("/admin/collections")({
  beforeLoad: () => {
    throw redirect({ to: "/admin/categories", replace: true });
  },
});

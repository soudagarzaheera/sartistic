import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        // Reuse data fetched in the last 30 s when moving between pages
        // instead of re-requesting it from Supabase every time.
        staleTime: 30_000,
        // One quick retry; the default (3 retries with back-off) made a failing
        // request take ~7 s before any error was shown.
        retry: 1,
        retryDelay: 500,
        // Don't refetch everything each time the browser tab regains focus.
        refetchOnWindowFocus: false,
      },
    },
  });

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
  });

  return router;
};

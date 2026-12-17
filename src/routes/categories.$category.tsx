import { createFileRoute, redirect } from "@tanstack/react-router";

// Shareable per-category links (e.g. for ads) open the store home filtered by
// that category.
export const Route = createFileRoute("/categories/$category")({
  beforeLoad: ({ params }) => {
    throw redirect({ to: "/", search: { category: params.category } });
  },
});

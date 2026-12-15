/**
 * Marks the paid proposal accepted, rejects the project's other pending
 * proposals and moves the project to in_progress. Idempotent, so a repeated
 * confirmation is harmless. Failures are logged, not thrown: the payment
 * itself is already recorded and must not be retried because of this
 * bookkeeping.
 */
// deno-lint-ignore no-explicit-any
export async function finalizeProjectHire(
  admin: any,
  projectId: string,
  sellerId: string,
  proposalId: string | null,
) {
  let query = admin
    .from("proposals")
    .select("id")
    .eq("project_id", projectId)
    .eq("freelancer_id", sellerId);
  if (proposalId) query = query.eq("id", proposalId);
  const { data: paid, error: findError } = await query
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (findError || !paid) {
    console.error("Paid proposal not found for project", projectId, findError);
    return;
  }

  const { error: acceptError } = await admin
    .from("proposals")
    .update({ status: "accepted" })
    .eq("id", paid.id);
  if (acceptError) console.error("Failed to accept paid proposal:", acceptError);

  const { error: rejectError } = await admin
    .from("proposals")
    .update({ status: "rejected" })
    .eq("project_id", projectId)
    .neq("id", paid.id)
    .in("status", ["pending", "accepted"]);
  if (rejectError) console.error("Failed to reject other proposals:", rejectError);

  const { error: projectError } = await admin
    .from("projects")
    .update({ status: "in_progress" })
    .eq("id", projectId)
    .eq("status", "open");
  if (projectError) console.error("Failed to start project:", projectError);
}

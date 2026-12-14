"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { boardSinceLastClear } from "@/lib/clearedBoard";
import { sendNewQuestionEmail } from "@/lib/email";

export async function submitPick(prevState, formData) {
  const contestantId = String(formData.get("contestantId") || "");
  if (!contestantId) {
    return { error: "Pick a contestant first." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { error: "You need to be logged in." };
  }

  const { data: week, error: weekError } = await supabase.rpc(
    "current_season_week"
  );
  if (weekError || !week) {
    return { error: "Couldn't find the current week. Try again." };
  }

  if (week === 1) {
    return { error: "No picks in week 1 — it's just to get a feel for the season." };
  }

  // The pick screen already hides itself once a player is eliminated, but
  // that's UI, not a security boundary — this action is a direct POST target
  // regardless of what's rendered, so re-check here too.
  const { data: pastPicks } = await supabase
    .from("picks")
    .select("week, contestant_id, contestants(status, eliminated_week)")
    .eq("player_id", user.id)
    .lt("week", week);
  const alreadyOut = (pastPicks || []).some(
    (p) => p.contestants?.status === "eliminated" && p.contestants.eliminated_week === p.week
  );
  if (alreadyOut) {
    return { error: "You've been eliminated and can't submit picks anymore." };
  }

  // A pick screen left open from before an elimination still lists that
  // contestant, so check their status here too. Revalidating swaps the stale
  // list for the current one.
  const { data: contestant } = await supabase
    .from("contestants")
    .select("status")
    .eq("id", contestantId)
    .maybeSingle();
  if (contestant?.status !== "active") {
    revalidatePath("/pick");
    return { error: "That contestant is out of the game. Please pick someone else." };
  }

  // Same one-pick rule the pick screen greys cards out by, checked here too
  // since the screen alone doesn't stop a direct submit.
  const { data: activeContestants } = await supabase
    .from("contestants")
    .select("id")
    .eq("status", "active");
  const { usedIds } = boardSinceLastClear(
    pastPicks || [],
    new Set((activeContestants || []).map((c) => c.id)),
    week
  );
  if (usedIds.has(contestantId)) {
    revalidatePath("/pick");
    return { error: "You've already picked them since you last cleared the board. Please pick someone else." };
  }

  // RLS also enforces player_id = auth.uid(), is_approved, and week = current
  // week — this upsert can only ever affect the caller's own current pick.
  const { error } = await supabase
    .from("picks")
    .upsert(
      { player_id: user.id, week, contestant_id: contestantId },
      { onConflict: "player_id,week" }
    );

  if (error) {
    return { error: "Couldn't save your pick — it may be locked already." };
  }

  revalidatePath("/pick");
  revalidatePath("/");
  return { success: true };
}

export async function renameSelf(prevState, formData) {
  const newName = String(formData.get("displayName") || "").trim();
  if (!newName) {
    return { error: "Enter a name." };
  }
  if (newName.length > 40) {
    return { error: "Name is too long." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { error: "You need to be logged in." };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name")
    .eq("id", user.id)
    .single();

  if (profile?.display_name?.toLowerCase() !== newName.toLowerCase()) {
    const { data: taken } = await supabase.rpc("display_name_taken", { check_name: newName });
    if (taken) {
      return { error: `"${newName}" is already taken by another player.` };
    }
  }

  const { error } = await supabase.rpc("rename_self", { new_name: newName });
  if (error) {
    return { error: "Couldn't save that name — try again." };
  }

  revalidatePath("/", "layout");
  return { success: true, displayName: newName };
}

export async function askQuestion(prevState, formData) {
  const question = String(formData.get("question") || "").trim();
  if (!question) {
    return { error: "Type your question first." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { error: "You need to be logged in." };
  }

  const { error } = await supabase.from("questions").insert({ player_id: user.id, question });
  if (error) {
    return { error: "Couldn't send your question — try again." };
  }

  // Let the commissioner know by email. Players can't read admins' emails
  // under RLS, so this one narrow, server-only lookup uses the service role.
  // A failed email never fails the question itself.
  try {
    const { data: asker } = await supabase
      .from("profiles")
      .select("display_name")
      .eq("id", user.id)
      .single();
    const { data: admins } = await createAdminClient()
      .from("profiles")
      .select("email")
      .eq("is_admin", true);
    await sendNewQuestionEmail({
      to: (admins || []).map((a) => a.email).filter(Boolean),
      askerName: asker?.display_name,
      question,
    });
  } catch (err) {
    console.error("New-question email lookup failed:", err);
  }

  return { success: true };
}

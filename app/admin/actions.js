"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { autoPickStragglers } from "@/lib/autoPickStragglers";
import { sendApprovalEmail, sendQuestionAnsweredEmail, sendReminderEmail } from "@/lib/email";

async function requireAdmin(supabase) {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("is_admin")
    .eq("id", user.id)
    .single();

  return profile?.is_admin ? user : null;
}

export async function approvePlayer(prevState, formData) {
  const profileId = String(formData.get("profileId") || "");
  if (!profileId) return { error: "Missing player." };

  const supabase = await createClient();
  if (!(await requireAdmin(supabase))) return { error: "Admins only." };

  const { data: player } = await supabase
    .from("profiles")
    .select("email, display_name")
    .eq("id", profileId)
    .single();

  const { error } = await supabase
    .from("profiles")
    .update({ is_approved: true })
    .eq("id", profileId);

  if (error) return { error: "Couldn't approve that player." };

  await sendApprovalEmail({ to: player?.email, displayName: player?.display_name });

  revalidatePath("/admin");
  return { success: true };
}

export async function rejectPlayer(prevState, formData) {
  const profileId = String(formData.get("profileId") || "");
  if (!profileId) return { error: "Missing player." };

  const supabase = await createClient();
  if (!(await requireAdmin(supabase))) return { error: "Admins only." };

  const { error } = await createAdminClient().auth.admin.deleteUser(profileId);
  if (error) return { error: "Couldn't reject that player." };

  revalidatePath("/admin");
  return { success: true };
}

export async function promoteToAdmin(prevState, formData) {
  const profileId = String(formData.get("profileId") || "");
  if (!profileId) return { error: "Missing player." };

  const supabase = await createClient();
  if (!(await requireAdmin(supabase))) return { error: "Admins only." };

  const { error } = await supabase
    .from("profiles")
    .update({ is_admin: true })
    .eq("id", profileId);

  if (error) return { error: "Couldn't make them a co-admin." };

  revalidatePath("/admin");
  return { success: true };
}

export async function revokeAccess(prevState, formData) {
  const profileId = String(formData.get("profileId") || "");
  if (!profileId) return { error: "Missing player." };

  const supabase = await createClient();
  const user = await requireAdmin(supabase);
  if (!user) return { error: "Admins only." };
  if (profileId === user.id) return { error: "You can't revoke your own access." };

  const { error } = await supabase
    .from("profiles")
    .update({ is_approved: false, is_admin: false })
    .eq("id", profileId);

  if (error) return { error: "Couldn't revoke access." };

  revalidatePath("/admin");
  return { success: true };
}

export async function updateVenmoHandle(prevState, formData) {
  const profileId = String(formData.get("profileId") || "");
  if (!profileId) return { error: "Missing player." };
  const venmoHandle = String(formData.get("venmoHandle") || "").trim().replace(/^@/, "");

  const supabase = await createClient();
  if (!(await requireAdmin(supabase))) return { error: "Admins only." };

  const { error } = await supabase
    .from("profiles")
    .update({ venmo_handle: venmoHandle || null })
    .eq("id", profileId);

  if (error) return { error: "Couldn't save that Venmo handle." };

  revalidatePath("/admin");
  return { success: true };
}

export async function bulkApprove(prevState, formData) {
  const raw = String(formData.get("emails") || "");
  const emails = [...new Set(
    raw
      .split(/[\n,]/)
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean)
  )];
  if (emails.length === 0) return { error: "Paste at least one email." };

  const invalid = emails.filter((e) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));
  if (invalid.length > 0) {
    return {
      error: `This doesn't look like a complete email address, so nobody was approved: ${invalid.join(", ")}. Double-check for typos or a missing ".com" and try again.`,
    };
  }

  const supabase = await createClient();
  if (!(await requireAdmin(supabase))) return { error: "Admins only." };

  const { data: matches, error } = await supabase
    .from("profiles")
    .update({ is_approved: true })
    .in("email", emails)
    .eq("is_approved", false)
    .select("email, display_name");

  if (error) return { error: "Couldn't bulk-approve — try again." };

  await Promise.all(
    (matches || []).map((m) => sendApprovalEmail({ to: m.email, displayName: m.display_name }))
  );

  const matchedEmails = new Set((matches || []).map((m) => m.email));
  const notYetSignedUp = emails.filter((e) => !matchedEmails.has(e));

  // Anyone who hasn't signed up yet gets pre-cleared — the signup trigger
  // checks this table and approves them the moment they create an account.
  if (notYetSignedUp.length > 0) {
    const { error: preApproveError } = await supabase
      .from("pre_approved_emails")
      .upsert(notYetSignedUp.map((email) => ({ email })), { onConflict: "email" });
    if (preApproveError) return { error: "Couldn't bulk-approve — try again." };
  }

  revalidatePath("/admin");
  return {
    success: true,
    summary: `Approved ${matches?.length || 0} of ${emails.length} right away.` +
      (notYetSignedUp.length > 0
        ? ` ${notYetSignedUp.length} haven't signed up yet — they'll be approved automatically the moment they do.`
        : ""),
  };
}

export async function toggleMute(prevState, formData) {
  const profileId = String(formData.get("profileId") || "");
  const mute = formData.get("mute") === "true";
  if (!profileId) return { error: "Missing player." };

  const supabase = await createClient();
  if (!(await requireAdmin(supabase))) return { error: "Admins only." };

  const { error } = await supabase
    .from("profiles")
    .update({ chat_muted: mute })
    .eq("id", profileId);

  if (error) return { error: "Couldn't update mute status." };

  revalidatePath("/admin");
  return { success: true };
}

export async function addContestant(prevState, formData) {
  const name = String(formData.get("name") || "").trim();
  const tribe = String(formData.get("tribe") || "").trim();
  if (!name) return { error: "Enter a contestant name." };

  const supabase = await createClient();
  if (!(await requireAdmin(supabase))) return { error: "Admins only." };

  const { error } = await supabase
    .from("contestants")
    .insert({ name, tribe: tribe || null });

  if (error) return { error: "Couldn't add that contestant." };

  revalidatePath("/admin");
  return { success: true };
}

export async function closeWeek(prevState, formData) {
  const supabase = await createClient();
  const user = await requireAdmin(supabase);
  if (!user) return { error: "Admins only." };

  const eliminatedIds = formData.getAll("eliminate").map(String);
  const skipAutoPick = formData.get("skipAutoPick") === "true";

  // Finale picks are winner picks, so nobody gets knocked out for picking
  // someone voted out on finale night — and the finale week has to stay the
  // current week so the Results page knows which picks decide the pot.
  if (await isFinaleWeek(supabase)) {
    return { error: "It's the final week — declare the winner instead of closing the week." };
  }

  const { data: seasonState } = await supabase
    .from("season_state")
    .select("current_week")
    .eq("id", 1)
    .single();
  const week = seasonState?.current_week ?? 1;

  if (eliminatedIds.length > 0) {
    const { error: elimError } = await supabase
      .from("contestants")
      .update({ status: "eliminated", eliminated_week: week })
      .in("id", eliminatedIds);
    if (elimError) return { error: "Couldn't record eliminations." };
  }

  // Normally a no-op by this point — stragglers are auto-picked when the
  // week gets locked. This only catches players who slipped through if the
  // admin closed the week without locking picks first. skipAutoPick (bye
  // weeks like week 1, where nobody picks at all) turns this off entirely,
  // since otherwise everyone with no pick would get one invented for them.
  // Week 1 also always skips regardless of the checkbox — nobody can submit
  // a real pick there (enforced at the RLS level), so nobody should end up
  // with an invented one either.
  if (!skipAutoPick && week !== 1) {
    const { data: pool } = await supabase
      .from("contestants")
      .select("id, name")
      .or(`status.eq.active,eliminated_week.eq.${week}`)
      .order("name");

    const autoPickError = await autoPickStragglers(supabase, week, pool || []);
    if (autoPickError) return { error: "Couldn't auto-pick for stragglers." };
  }

  const { error: advanceError } = await supabase
    .from("season_state")
    .update({ current_week: week + 1, picks_locked: false })
    .eq("id", 1);
  if (advanceError) return { error: "Couldn't advance the week." };

  revalidatePath("/admin");
  revalidatePath("/pick");
  revalidatePath("/");
  return { success: true };
}

export async function startSeason(prevState, formData) {
  const supabase = await createClient();
  if (!(await requireAdmin(supabase))) return { error: "Admins only." };

  const { error } = await supabase
    .from("season_state")
    .update({ season_started: true })
    .eq("id", 1);
  if (error) return { error: "Couldn't start the season." };

  revalidatePath("/admin");
  revalidatePath("/pick");
  revalidatePath("/");
  return { success: true };
}

export async function lockPicks(prevState, formData) {
  const supabase = await createClient();
  if (!(await requireAdmin(supabase))) return { error: "Admins only." };

  const skipAutoPick = formData.get("skipAutoPick") === "true";

  const { data: seasonState } = await supabase
    .from("season_state")
    .select("current_week")
    .eq("id", 1)
    .single();
  const week = seasonState?.current_week ?? 1;

  if (!skipAutoPick && week !== 1) {
    const { data: pool } = await supabase
      .from("contestants")
      .select("id, name")
      .eq("status", "active")
      .order("name");

    const autoPickError = await autoPickStragglers(supabase, week, pool || []);
    if (autoPickError) return { error: "Couldn't auto-pick for stragglers." };
  }

  const { error } = await supabase
    .from("season_state")
    .update({ picks_locked: true })
    .eq("id", 1);

  if (error) return { error: "Couldn't lock picks." };

  revalidatePath("/admin");
  revalidatePath("/pick");
  return { success: true };
}

async function logCorrection(supabase, adminId, description) {
  await supabase.from("corrections").insert({ admin_id: adminId, description });
}

export async function fixPick(prevState, formData) {
  const playerId = String(formData.get("playerId") || "");
  const week = Number(formData.get("week"));
  const contestantId = String(formData.get("contestantId") || "");
  if (!playerId || !week || !contestantId) return { error: "Fill in player, week, and contestant." };

  const supabase = await createClient();
  const admin = await requireAdmin(supabase);
  if (!admin) return { error: "Admins only." };

  const [{ data: player }, { data: newContestant }, { data: existingPick }] = await Promise.all([
    supabase.from("profiles").select("display_name").eq("id", playerId).single(),
    supabase.from("contestants").select("name").eq("id", contestantId).single(),
    supabase.from("picks").select("contestant_id, contestants(name)").eq("player_id", playerId).eq("week", week).maybeSingle(),
  ]);

  const { error } = await supabase
    .from("picks")
    .upsert({ player_id: playerId, week, contestant_id: contestantId }, { onConflict: "player_id,week" });

  if (error) return { error: "Couldn't save that correction." };

  const from = existingPick?.contestants?.name;
  const playerName = player?.display_name || "Unknown player";
  const newName = newContestant?.name || "Unknown contestant";
  await logCorrection(
    supabase,
    admin.id,
    from && from !== newName
      ? `Changed ${playerName}'s week ${week} pick from ${from} to ${newName}.`
      : `Set ${playerName}'s week ${week} pick to ${newName}.`
  );

  revalidatePath("/admin");
  revalidatePath("/");
  revalidatePath("/grid");
  revalidatePath("/results");
  return { success: true };
}

export async function fixContestantStatus(prevState, formData) {
  const contestantId = String(formData.get("contestantId") || "");
  const action = String(formData.get("statusAction") || "");
  const week = Number(formData.get("week"));
  if (!contestantId || (action !== "eliminate" && action !== "revert")) {
    return { error: "Missing contestant or action." };
  }
  if (action === "eliminate" && !week) return { error: "Enter which week they were eliminated." };

  const supabase = await createClient();
  const admin = await requireAdmin(supabase);
  if (!admin) return { error: "Admins only." };

  const { data: contestant } = await supabase
    .from("contestants")
    .select("name, status, eliminated_week")
    .eq("id", contestantId)
    .single();
  const name = contestant?.name || "Unknown contestant";

  const update =
    action === "eliminate"
      ? { status: "eliminated", eliminated_week: week }
      : { status: "active", eliminated_week: null };

  const { error } = await supabase.from("contestants").update(update).eq("id", contestantId);
  if (error) return { error: "Couldn't update that contestant." };

  await logCorrection(
    supabase,
    admin.id,
    action === "eliminate"
      ? `Marked ${name} eliminated in week ${week}${contestant?.status === "eliminated" ? ` (was week ${contestant.eliminated_week})` : ""}.`
      : `Reverted ${name} to active (was eliminated week ${contestant?.eliminated_week}).`
  );

  revalidatePath("/admin");
  revalidatePath("/");
  revalidatePath("/grid");
  revalidatePath("/results");
  return { success: true };
}

export async function updateTotalPrizePool(prevState, formData) {
  const raw = String(formData.get("amount") || "").trim();
  const amount = raw === "" ? null : Number(raw);
  if (raw !== "" && (Number.isNaN(amount) || amount < 0)) {
    return { error: "Enter a valid dollar amount." };
  }

  const supabase = await createClient();
  if (!(await requireAdmin(supabase))) return { error: "Admins only." };

  const { error } = await supabase
    .from("season_state")
    .update({ total_prize_pool: amount })
    .eq("id", 1);
  if (error) return { error: "Couldn't save that." };

  revalidatePath("/admin");
  revalidatePath("/results");
  return { success: true };
}

export async function updateContestantTribe(prevState, formData) {
  const contestantId = String(formData.get("contestantId") || "");
  const tribe = String(formData.get("tribe") || "").trim();
  if (!contestantId) return { error: "Missing contestant." };

  const supabase = await createClient();
  const admin = await requireAdmin(supabase);
  if (!admin) return { error: "Admins only." };

  const { data: contestant } = await supabase
    .from("contestants")
    .select("name, tribe")
    .eq("id", contestantId)
    .single();

  const { error } = await supabase
    .from("contestants")
    .update({ tribe: tribe || null })
    .eq("id", contestantId);
  if (error) return { error: "Couldn't update that contestant's tribe." };

  await logCorrection(
    supabase,
    admin.id,
    `Changed ${contestant?.name || "a contestant"}'s tribe from ${contestant?.tribe || "—"} to ${tribe || "—"}.`
  );

  revalidatePath("/admin");
  revalidatePath("/");
  revalidatePath("/pick");
  revalidatePath("/grid");
  revalidatePath("/results");
  return { success: true };
}

export async function answerQuestion(prevState, formData) {
  const questionId = String(formData.get("questionId") || "");
  const answer = String(formData.get("answer") || "").trim();
  if (!questionId) return { error: "Missing question." };
  if (!answer) return { error: "Type a reply first." };

  const supabase = await createClient();
  if (!(await requireAdmin(supabase))) return { error: "Admins only." };

  const { data: q } = await supabase
    .from("questions")
    .select("question, profiles(display_name, email)")
    .eq("id", questionId)
    .single();

  const { error } = await supabase
    .from("questions")
    .update({ answer, answered: true })
    .eq("id", questionId);
  if (error) return { error: "Couldn't save your reply." };

  await sendQuestionAnsweredEmail({
    to: q?.profiles?.email,
    displayName: q?.profiles?.display_name,
    question: q?.question,
    answer,
  });

  revalidatePath("/admin");
  revalidatePath("/");
  return { success: true };
}

export async function sendReminder(prevState, formData) {
  const subject = String(formData.get("subject") || "").trim();
  const message = String(formData.get("message") || "").trim();
  if (!subject || !message) return { error: "Subject and message are both required." };

  const supabase = await createClient();
  if (!(await requireAdmin(supabase))) return { error: "Admins only." };

  const { data: players, error } = await supabase
    .from("profiles")
    .select("email, display_name")
    .not("email", "is", null);
  if (error) return { error: "Couldn't load the player list." };

  const recipients = (players || []).filter((p) => p.email);
  if (recipients.length === 0) return { error: "No player emails on file." };

  // Sent one request per recipient rather than one email with everyone in
  // "to" (which would expose every address to every other player). Resend's
  // plan caps this at 10 requests/second, so a pool this size (~100 players)
  // firing all at once got every single request 429'd — batch and pace them
  // instead of Promise.all-ing the whole list.
  const BATCH_SIZE = 8;
  const results = [];
  for (let i = 0; i < recipients.length; i += BATCH_SIZE) {
    const batch = recipients.slice(i, i + BATCH_SIZE);
    const batchResults = await Promise.all(
      batch.map((p) => sendReminderEmail({ to: p.email, displayName: p.display_name, subject, message }))
    );
    results.push(...batchResults);
    if (i + BATCH_SIZE < recipients.length) {
      await new Promise((resolve) => setTimeout(resolve, 1100));
    }
  }
  const sentCount = results.filter((r) => r.ok).length;

  if (sentCount === 0) return { error: "Couldn't send — check that RESEND_API_KEY is set." };

  return { success: true, sentCount, totalCount: recipients.length };
}

export async function deleteQuestion(prevState, formData) {
  const questionId = String(formData.get("questionId") || "");
  if (!questionId) return { error: "Missing question." };

  const supabase = await createClient();
  if (!(await requireAdmin(supabase))) return { error: "Admins only." };

  const { error } = await supabase.from("questions").delete().eq("id", questionId);
  if (error) return { error: "Couldn't delete that question." };

  revalidatePath("/admin");
  revalidatePath("/");
  return { success: true };
}

export async function updateCommissionerMessage(prevState, formData) {
  const message = String(formData.get("message") || "").trim();

  const supabase = await createClient();
  if (!(await requireAdmin(supabase))) return { error: "Admins only." };

  const { error } = await supabase
    .from("season_state")
    .update({ commissioner_message: message || null })
    .eq("id", 1);

  if (error) return { error: "Couldn't save that message." };

  revalidatePath("/admin");
  revalidatePath("/");
  return { success: true };
}

// Queried on its own (not bundled into a bigger season_state select) so that
// if the 0025 migration hasn't been run yet, this reads as "not the finale"
// instead of breaking the query around it.
async function isFinaleWeek(supabase) {
  const { data } = await supabase.from("season_state").select("is_finale").eq("id", 1).maybeSingle();
  return !!data?.is_finale;
}

export async function setFinaleWeek(prevState, formData) {
  const on = formData.get("finale") === "on";

  const supabase = await createClient();
  if (!(await requireAdmin(supabase))) return { error: "Admins only." };

  const { error } = await supabase.from("season_state").update({ is_finale: on }).eq("id", 1);
  if (error) return { error: "Couldn't change the final week setting." };

  revalidatePath("/admin");
  revalidatePath("/pick");
  revalidatePath("/");
  return { success: true };
}

export async function declareWinner(prevState, formData) {
  const contestantId = String(formData.get("contestantId") || "");
  if (!contestantId) return { error: "Pick a winner." };

  const supabase = await createClient();
  if (!(await requireAdmin(supabase))) return { error: "Admins only." };

  // The pot goes to whoever picked the winner in the finale week, which is
  // only known once Final week is switched on.
  if (!(await isFinaleWeek(supabase))) {
    return { error: "Turn on Final week first, so the finale picks count." };
  }

  const { error } = await supabase
    .from("season_state")
    .update({ season_winner_contestant_id: contestantId, is_complete: true })
    .eq("id", 1);

  if (error) return { error: "Couldn't declare the winner." };

  revalidatePath("/admin");
  revalidatePath("/results");
  revalidatePath("/");
  return { success: true };
}

import { createClient } from "@/lib/supabase/server";

export async function getParticipantNavProfile() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("first_name, last_name")
    .eq("id", user.id)
    .maybeSingle();
  const displayName = [profile?.first_name, profile?.last_name].filter(Boolean).join(" ").trim()
    || user.email || "your profile";
  return { displayName, email: user.email };
}

import { supabase } from "./supabaseclient.js";

const ord = (x) => x.position ?? x.order_index ?? x.sort_order ?? x.id;

export async function getUserId() {
  const { data } = await supabase.auth.getSession();
  return data.session?.user?.id ?? null;
}

// Dashboard-da seçilmiş field adları: profiles.fields (məs. ["Web", "Backend"])
export async function getMyFieldNames() {
  const uid = await getUserId();
  if (!uid) return [];
  const { data, error } = await supabase
    .from("profiles")
    .select("fields")
    .eq("id", uid)
    .maybeSingle();
  if (error) {
    console.error("profiles error:", error.code, error.message);
    return [];
  }
  return data?.fields ?? [];
}

// Units the learner marked as already known: optional, they never block the next one
async function getKnownStageIds() {
  const uid = await getUserId();
  if (!uid) return new Set();
  const { data } = await supabase.from("user_known_stages").select("stage_id").eq("user_id", uid);
  return new Set((data || []).map((r) => r.stage_id));
}

// Seçilmiş field-lərin roadmap-ları, mərhələləri və dərsləri ilə (Mobile üçün iki dənə)
export async function getMyRoadmaps() {
  const names = await getMyFieldNames();
  if (!names.length) return [];

  const { data, error } = await supabase
    .from("roadmaps")
    .select("*, stages(*, lessons(*))")
    .in("field", names);
  if (error) {
    console.error("roadmaps error:", error.code, error.message);
    return [];
  }

  const known = await getKnownStageIds();
  const sorted = (data || [])
    .sort((a, b) => names.indexOf(a.field) - names.indexOf(b.field))
    .map((r) => ({
      ...r,
      stages: (r.stages || [])
        .sort((a, b) => ord(a) - ord(b))
        .map((s) => ({
          ...s,
          known: known.has(s.id),
          lessons: (s.lessons || []).sort((a, b) => ord(a) - ord(b)),
        })),
    }));

  return filterByTrack(sorted, await getMobileTrack());
}

// Supabase bir sorğuda ən çox 1000 sətir qaytarır — hamısını hissə-hissə oxuyur
const PAGE = 1000;
export async function selectAll(query) {
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await query().range(from, from + PAGE - 1);
    if (error) return { data: null, error };
    rows.push(...data);
    if (data.length < PAGE) return { data: rows, error: null };
  }
}

// { [lessonId]: "completed" } — dərs + keçilmiş quiz + layihə (my_completed_items view-su)
export async function getProgress() {
  const { data, error } = await selectAll(() =>
    supabase.from("my_completed_items").select("lesson_id").order("lesson_id"),
  );
  if (error) {
    console.error("progress error:", error.code, error.message);
    return {};
  }
  const map = {};
  (data || []).forEach((p) => (map[p.lesson_id] = "completed"));
  return map;
}

// Dərsi tamamla (dərs səhifəsində "Mark as complete")
export async function markLessonComplete(lessonId) {
  const uid = await getUserId();
  if (!uid) return false;
  const { error } = await supabase.from("user_progress").upsert(
    {
      user_id: uid,
      lesson_id: lessonId,
      status: "completed",
      completed_at: new Date().toISOString(),
    },
    { onConflict: "user_id,lesson_id" },
  );
  if (error) console.error("markLessonComplete error:", error.code, error.message);
  return !error;
}

// Tamamlamanı geri al
export async function unmarkLesson(lessonId) {
  const uid = await getUserId();
  if (!uid) return false;
  const { error } = await supabase
    .from("user_progress")
    .delete()
    .eq("user_id", uid)
    .eq("lesson_id", lessonId);
  if (error) console.error("unmarkLesson error:", error.code, error.message);
  return !error;
}

export function lessonsOf(roadmap) {
  return roadmap.stages.flatMap((s) => s.lessons);
}

// Units marked as already known are optional, so they are left out of the percentage
export function roadmapStats(roadmap, progress) {
  const all = roadmap.stages.filter((s) => !s.known).flatMap((s) => s.lessons);
  const done = all.filter((l) => progress[l.id] === "completed").length;
  const total = all.length;
  return { done, total, percent: total ? Math.round((done / total) * 100) : 0 };
}

// field -> { done, total, percent } (Mobile-də irəli olan yol götürülür)
export function fieldStats(roadmaps, progress) {
  const out = {};
  roadmaps.forEach((r) => {
    const s = roadmapStats(r, progress);
    if (!out[r.field] || s.done > out[r.field].done) out[r.field] = s;
  });
  return out;
}

// Roadmap-dakı ilk tamamlanmamış dərs
export function nextLesson(roadmap, progress) {
  const undone = (l) => progress[l.id] !== "completed";
  const wanted = roadmap.stages.filter((s) => !s.known).flatMap((s) => s.lessons);
  return wanted.find(undone) || lessonsOf(roadmap).find(undone) || null;
}

// Ardıcıl XP qazanılan günlər (profildəki ilə eyni). İstirahət günləri (rest days) seriyanı qırmır; hesablama bazadadır.
export async function getStreakInfo() {
  const { data } = await supabase.rpc("get_my_streak");
  return data || { current: 0, rest_used: false, rest_today: false };
}

export async function getStreak() {
  return (await getStreakInfo()).current;
}

export async function getMobileTrack() {
  const uid = await getUserId();
  if (!uid) return null;
  const { data } = await supabase
    .from("profiles")
    .select("mobile_track")
    .eq("id", uid)
    .maybeSingle();
  return data?.mobile_track || null;
}

// Uğurlu olub-olmadığını qaytarır (true / false)
export async function setMobileTrack(track) {
  const uid = await getUserId();
  if (!uid) return false;
  const { error } = await supabase
    .from("profiles")
    .update({ mobile_track: track })
    .eq("id", uid);
  if (error) console.error("mobile track error", error);
  return !error;
}

// Mobile-ın iki roadmap-ından yalnız seçiləni saxla
export function filterByTrack(roadmaps, track) {
  if (!track) return roadmaps;
  const key = track.toLowerCase().startsWith("flutter") ? "flutter" : "react";
  return roadmaps.filter(
    (r) => r.field !== "Mobile" || (r.title || "").toLowerCase().includes(key),
  );
}

export function lessonKind(l) {
  const t = String(l?.kind || "").toLowerCase();
  if (t.includes("exam")) return "exam";
  if (t.includes("project")) return "project";
  if (t.includes("quiz")) return "quiz";
  return "lesson";
}

// Açıq bölmələr: ilk bölmə həmişə açıqdır, növbəti yalnız əvvəlkinin bütün mövzuları bitəndə açılır
export function unlockedStageIds(roadmap, progress) {
  const open = new Set();
  let reached = true;
  for (const s of roadmap.stages) {
    // a unit marked as known is always open, so its quiz can be taken at any time
    if (reached || s.known) open.add(s.id);
    if (!s.known && !s.lessons.every((l) => progress[l.id] === "completed")) reached = false;
  }
  return open;
}

export const LOCK_MESSAGE = "Finish the previous unit's lessons first.";

// Bu cihazda tamamlanmış mövzular (lab bitəndə "lab:<id>" kimi yazılır)
export function localDoneIds() {
  try {
    const list = JSON.parse(localStorage.getItem("lp-quiz-passed"));
    if (!Array.isArray(list)) return [];
    return list.filter((k) => String(k).startsWith("lab:")).map((k) => String(k).slice(4));
  } catch {
    return [];
  }
}

// Bazadakı irəliləyiş + bu cihazda tamamlananlar
const OWNER_KEY = "lp-owner";

// localStorage-dakı işarələr başqa hesaba aiddirsə təmizlə
function claimLocalProgress(uid) {
  try {
    const owner = localStorage.getItem(OWNER_KEY);
    if (owner && owner !== uid) localStorage.removeItem("lp-quiz-passed");
    localStorage.setItem(OWNER_KEY, uid);
  } catch {
    /* localStorage əlçatmazdır */
  }
}

// Bazadakı irəliləyiş + bu cihazda bu hesabın tamamladıqları (bazaya da yazılır)
export async function getFullProgress() {
  const uid = await getUserId();
  if (!uid) return {};

  claimLocalProgress(uid);

  const merged = { ...(await getProgress()) };
  const pending = localDoneIds().filter((id) => !merged[id]);

  pending.forEach((id) => (merged[id] = "completed"));
  await Promise.all(pending.map((id) => markLessonComplete(id)));

  return merged;
}
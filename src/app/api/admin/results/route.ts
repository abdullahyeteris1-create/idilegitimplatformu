import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { isAdminSessionValid } from "@/lib/auth/adminSession";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
const RESULTS_TABLE = process.env.NEXT_PUBLIC_SUPABASE_RESULTS_TABLE ?? "exercise_results";
const VALID_ID = /^[a-zA-Z0-9-]{1,128}$/;

/** Teacher reporting uses the platform's existing admin session; filters are always enforced server-side. */
export async function GET(request: NextRequest) {
  if (!isAdminSessionValid(request)) {
    return NextResponse.json({ ok: false, message: "Yetkisiz erişim." }, { status: 401 });
  }

  const studentId = request.nextUrl.searchParams.get("studentId")?.trim();
  if (studentId && !VALID_ID.test(studentId)) {
    return NextResponse.json({ ok: false, message: "Geçersiz öğrenci kimliği." }, { status: 400 });
  }

  const supabase = getSupabaseServerClient();
  if (!supabase) return NextResponse.json({ ok: false, message: "Sunucu yapılandırması eksik." }, { status: 500 });

  let query = supabase
    .from(RESULTS_TABLE)
    .select("id,student_id,student_name,username,exercise_type,exercise_title,correct_count,wrong_count,score,success_rate,details,completed_at,created_at,program_task_id")
    .order("completed_at", { ascending: false })
    .limit(studentId ? 2000 : 1000);

  if (studentId) query = query.eq("student_id", studentId);

  const { data, error } = await query;
  if (error || !Array.isArray(data)) {
    console.error("Admin result list failed", { code: error?.code ?? "unknown" });
    return NextResponse.json({ ok: false, message: "Sonuçlar alınamadı." }, { status: 500 });
  }

  return NextResponse.json({ ok: true, results: data }, { headers: { "Cache-Control": "private, no-store" } });
}

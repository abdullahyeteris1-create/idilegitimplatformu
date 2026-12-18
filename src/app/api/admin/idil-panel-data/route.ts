import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { isAdminSessionValid } from "@/lib/auth/adminSession";
import { getSupabaseServerClient, getSupabaseServiceRoleClient } from "@/lib/supabase/server";
import { fetchAllSupabasePages } from "@/lib/supabase/fetchAllPages";

export const runtime = "nodejs";

const TABLES = {
  students: process.env.NEXT_PUBLIC_SUPABASE_STUDENTS_TABLE ?? "students",
  courses: process.env.NEXT_PUBLIC_SUPABASE_COURSES_TABLE ?? "courses",
  schedules: process.env.NEXT_PUBLIC_SUPABASE_SCHEDULES_TABLE ?? "schedules",
  lessons: process.env.NEXT_PUBLIC_SUPABASE_LESSONS_TABLE ?? "lessons",
  measurements: process.env.NEXT_PUBLIC_SUPABASE_MEASUREMENTS_TABLE ?? "measurements",
  reports: process.env.NEXT_PUBLIC_SUPABASE_REPORTS_TABLE ?? "reports",
  texts: process.env.NEXT_PUBLIC_SUPABASE_TEXT_LIBRARY_TABLE ?? "text_library",
  results: process.env.NEXT_PUBLIC_SUPABASE_RESULTS_TABLE ?? "exercise_results",
  readingTests: process.env.NEXT_PUBLIC_SUPABASE_READING_TESTS_TABLE ?? "reading_tests",
} as const;

type TableKey = keyof typeof TABLES;
type MutableTable = "schedules" | "lessons";
const SCHEDULE_FIELDS = new Set(["student_id", "course_id", "lesson_date", "start_time", "end_time", "status", "notes", "updated_at"]);
const LESSON_FIELDS = new Set(["schedule_id", "course_id", "student_id", "lesson_no", "lesson_date", "text_title", "word_count", "duration_seconds", "words_per_minute", "comprehension_score", "focus_score", "completed_lesson_count", "status", "teacher_note", "updated_at"]);
const VALID_ID = /^[a-zA-Z0-9-]{1,128}$/;
const VALID_DATE = /^\d{4}-\d{2}-\d{2}$/;

function errorResponse(message: string, status: number) {
  return NextResponse.json({ ok: false, message }, { status, headers: { "Cache-Control": "private, no-store" } });
}

function isTableKey(value: string): value is TableKey {
  return Object.hasOwn(TABLES, value);
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function GET(request: NextRequest) {
  if (!isAdminSessionValid(request)) return errorResponse("Yetkisiz erişim.", 401);

  const tableKey = request.nextUrl.searchParams.get("table") ?? "";
  if (!isTableKey(tableKey)) return errorResponse("Geçersiz veri kaynağı.", 400);
  const table = TABLES[tableKey];
  const supabase = tableKey === "texts" || tableKey === "readingTests"
    ? getSupabaseServiceRoleClient()
    : getSupabaseServerClient();
  if (!supabase) return errorResponse("Sunucu yapılandırması eksik.", 500);

  const countOnly = request.nextUrl.searchParams.get("count") === "true";
  const minimalStudents = tableKey === "students" && request.nextUrl.searchParams.get("minimal") === "true";
  const safeStudentColumns = "id,name,username,class_name,phone,parent_name,parent_email,birth_date,is_active,status,education_status,education_level,assignment_mode,education_start_date,access_end_date,created_at,notes";
  let query = supabase.from(table).select(
    tableKey === "students" ? (minimalStudents ? "id,name,class_name,is_active" : safeStudentColumns) : tableKey === "schedules" && request.nextUrl.searchParams.get("withStudent") === "true"
      ? "*,students(name,class_name)"
      : "*",
    countOnly ? { count: "exact", head: true } : undefined,
  );
  const activeOnly = request.nextUrl.searchParams.get("activeOnly") === "true";
  if (tableKey === "students" && activeOnly) query = query.eq("status", "active").eq("is_active", true);

  const startDate = request.nextUrl.searchParams.get("startDate");
  const endDate = request.nextUrl.searchParams.get("endDate");
  if ((startDate && !VALID_DATE.test(startDate)) || (endDate && !VALID_DATE.test(endDate))) {
    return errorResponse("Geçersiz tarih aralığı.", 400);
  }
  if (tableKey === "schedules" && startDate) query = query.gte("lesson_date", startDate);
  if (tableKey === "schedules" && endDate) query = query.lte("lesson_date", endDate);

  if (tableKey === "students") query = query.order("name", { ascending: true });
  if (tableKey === "schedules") query = query.order("lesson_date", { ascending: true }).order("start_time", { ascending: true });
  if (tableKey === "lessons") query = query.order("lesson_date", { ascending: false }).order("created_at", { ascending: false });
  if (!countOnly && (tableKey === "texts" || tableKey === "readingTests")) {
    const orderedQuery = query.order("id", { ascending: true });
    const { data, error } = await fetchAllSupabasePages((from, to) => orderedQuery.range(from, to));
    if (error || !Array.isArray(data)) {
      console.error("Admin panel data query failed", { tableKey, code: error && "code" in error ? error.code : undefined });
      return errorResponse("Veriler alınamadı.", 500);
    }
    return NextResponse.json({ ok: true, rows: data }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  }
  if (!countOnly) query = query.limit(5000);

  const { data, count, error } = await query;
  if (error) {
    console.error("Admin panel data query failed", { tableKey, code: error.code });
    return errorResponse("Veriler alınamadı.", 500);
  }
  return NextResponse.json(countOnly ? { ok: true, count: count ?? 0 } : { ok: true, rows: data ?? [] }, {
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function POST(request: NextRequest) {
  if (!isAdminSessionValid(request)) return errorResponse("Yetkisiz erişim.", 401);
  let body: unknown;
  try { body = await request.json(); } catch { return errorResponse("Geçersiz istek gövdesi.", 400); }
  if (!isPlainRecord(body) || (body.table !== "schedules" && body.table !== "lessons")) return errorResponse("Geçersiz veri kaynağı.", 400);

  const tableKey = body.table as MutableTable;
  const operation = body.operation;
  const id = typeof body.id === "string" ? body.id.trim() : "";
  const values = body.values;
  if (!isPlainRecord(values) || !["insert", "update", "delete"].includes(String(operation))) return errorResponse("Geçersiz işlem.", 400);
  if ((operation === "update" || operation === "delete") && !VALID_ID.test(id)) return errorResponse("Geçersiz kayıt kimliği.", 400);
  if (operation === "delete" && Object.keys(values).length !== 0) return errorResponse("Silme isteğinde alan gönderilemez.", 400);

  const allowedFields = tableKey === "schedules" ? SCHEDULE_FIELDS : LESSON_FIELDS;
  if (Object.keys(values).some((key) => !allowedFields.has(key))) return errorResponse("İzin verilmeyen alan.", 400);
  if (Object.hasOwn(values, "student_id")) {
    if (typeof values.student_id !== "string" || !VALID_ID.test(values.student_id)) return errorResponse("Geçersiz öğrenci kimliği.", 400);
  }

  const supabase = getSupabaseServerClient();
  if (!supabase) return errorResponse("Sunucu yapılandırması eksik.", 500);
  if ((operation === "insert" || operation === "update") && typeof values.student_id === "string") {
    const { data: student, error } = await supabase.from(TABLES.students).select("id").eq("id", values.student_id).maybeSingle();
    if (error || !student) return errorResponse("Öğrenci bulunamadı.", 404);
  }

  let error: { code?: string; message?: string } | null = null;
  let row: Record<string, unknown> | null = null;
  if (operation === "insert") {
    const result = await supabase.from(TABLES[tableKey]).insert(values).select("*").maybeSingle();
    error = result.error;
    row = result.data as Record<string, unknown> | null;
  } else if (operation === "update") {
    const result = await supabase.from(TABLES[tableKey]).update({ ...values, updated_at: new Date().toISOString() }).eq("id", id).select("*").maybeSingle();
    error = result.error;
    row = result.data as Record<string, unknown> | null;
  } else {
    ({ error } = await supabase.from(TABLES[tableKey]).delete().eq("id", id));
  }
  if (error) {
    console.error("Admin panel data write failed", { tableKey, operation, code: error.code ?? "unknown" });
    return errorResponse("Kayıt güncellenemedi.", 500);
  }
  return NextResponse.json({ ok: true, ...(row ? { row } : {}) }, { headers: { "Cache-Control": "private, no-store" } });
}

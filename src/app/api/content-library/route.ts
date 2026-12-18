import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { isAdminSessionValid } from "@/lib/auth/adminSession";
import { getSupabaseServiceRoleClient } from "@/lib/supabase/server";
import { fetchAllSupabasePages } from "@/lib/supabase/fetchAllPages";

export const runtime = "nodejs";
const TABLES = { texts: process.env.NEXT_PUBLIC_SUPABASE_TEXT_LIBRARY_TABLE ?? "text_library", questions: process.env.NEXT_PUBLIC_SUPABASE_QUESTION_LIBRARY_TABLE ?? "question_library" } as const;
type Key = keyof typeof TABLES;
const TEXT_FIELDS = new Set(["id", "title", "category", "content", "is_active", "education_level", "created_at", "updated_at"]);
const QUESTION_FIELDS = new Set(["id", "text_id", "question", "options", "correct_answer", "explanation", "is_active", "question_order", "created_at", "updated_at"]);
const response = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
const keyOf = (key: string): key is Key => Object.hasOwn(TABLES, key);

export async function GET(request: NextRequest) {
  const key = request.nextUrl.searchParams.get("table") ?? "";
  if (!keyOf(key)) return response({ error: "Invalid content table" }, 400);
  const admin = request.nextUrl.searchParams.get("all") === "true";
  if (admin && !isAdminSessionValid(request)) return response({ error: "Unauthorized" }, 401);
  const db = getSupabaseServiceRoleClient();
  if (!db) return response({ error: "Server configuration unavailable" }, 500);
  let select = "*";
  if (key === "texts" && request.nextUrl.searchParams.get("excludeQuestions") === "true") {
    const relation = process.env.NEXT_PUBLIC_SUPABASE_COMPREHENSION_QUESTIONS_RELATION ?? "question_library";
    if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(relation)) return response({ error: "Invalid relation" }, 400);
    select += `,comprehension_questions:${relation}(id)`;
  }
  const sortField = key === "texts" ? "updated_at" : "created_at";
  const ascending = key === "questions";
  let query = db.from(TABLES[key]).select(select).order(sortField, { ascending }).order("id", { ascending: true });
  if (!admin || request.nextUrl.searchParams.get("active") === "true") query = query.eq("is_active", true);
  if (key === "texts" && request.nextUrl.searchParams.get("excludeQuestions") === "true") {
    const relation = process.env.NEXT_PUBLIC_SUPABASE_COMPREHENSION_QUESTIONS_RELATION ?? "question_library";
    query = query.is(relation, null);
  }
  const { data, error } = await fetchAllSupabasePages((from, to) => query.range(from, to));
  if (error || !Array.isArray(data)) return response({ error: "Content unavailable" }, 503);
  return response({ rows: data });
}

export async function POST(request: NextRequest) {
  if (!isAdminSessionValid(request)) return response({ error: "Unauthorized" }, 401);
  let body: unknown;
  try { body = await request.json(); } catch { return response({ error: "Invalid body" }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return response({ error: "Invalid body" }, 400);
  const input = body as Record<string, unknown>;
  if (typeof input.table !== "string" || !keyOf(input.table) || typeof input.operation !== "string") return response({ error: "Invalid operation" }, 400);
  const tableKey = input.table;
  const operation = input.operation;
  const values = input.values && typeof input.values === "object" && !Array.isArray(input.values) ? input.values as Record<string, unknown> : {};
  const fields = tableKey === "texts" ? TEXT_FIELDS : QUESTION_FIELDS;
  if (operation === "upsert" && (!Object.keys(values).length || Object.keys(values).some((field) => !fields.has(field)))) return response({ error: "Invalid fields" }, 400);
  const db = getSupabaseServiceRoleClient();
  if (!db) return response({ error: "Server configuration unavailable" }, 500);
  let query;
  if (operation === "upsert") query = db.from(TABLES[tableKey]).upsert(values, { onConflict: "id" }).select("*");
  else if (operation === "delete" && typeof input.id === "string" && input.id.length <= 128) query = db.from(TABLES[tableKey]).delete().eq("id", input.id).select("*");
  else if (operation === "set-active" && tableKey === "questions" && typeof values.text_id === "string" && typeof values.is_active === "boolean") query = db.from(TABLES.questions).update({ is_active: values.is_active, updated_at: new Date().toISOString() }).eq("text_id", values.text_id).select("*");
  else return response({ error: "Invalid operation" }, 400);
  const { data, error } = await query;
  if (error) return response({ error: "Content write failed", code: error.code ?? "unknown" }, 500);
  return response({ rows: data ?? [] });
}

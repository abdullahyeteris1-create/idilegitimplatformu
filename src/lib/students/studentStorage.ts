import { clearCurrentStudent, getCurrentStudent, getCurrentUser, setCurrentStudent, setCurrentUser } from "@/lib/auth/auth";
import { normalizeEducationLevel } from "@/lib/assignments/educationLevels";
import { DEMO_STUDENT, MOCK_STUDENTS } from "@/lib/students/mockStudents";
import { normalizeStudentStatus } from "@/lib/students/studentStatus";
import type { Student, WelcomeEmailStatus } from "@/lib/students/types";

const STUDENTS_STORAGE_KEY = "idil-students";

type StudentInput = {
  name: string;
  username: string;
  password: string;
  classLevel?: string;
  parentName?: string;
  parentPhone?: string;
  parentEmail?: string;
  /** @deprecated Use parentEmail. */
  email?: string;
  welcomeEmailSentAt?: string;
  welcomeEmailStatus?: WelcomeEmailStatus;
  birthDate?: string;
  profileImageUrl?: string;
  status?: Student["status"];
  educationStatus?: "general" | "speed-reading";
  educationLevel?: Student["educationLevel"];
  assignmentMode?: Student["assignmentMode"];
  notes?: string;
};

function hasWindow(): boolean {
  return typeof window !== "undefined";
}

function normalizeOptional(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function normalizeWelcomeEmailStatus(value: unknown): WelcomeEmailStatus | undefined {
  return value === "sent" || value === "failed" || value === "not_requested"
    ? value
    : undefined;
}

function isUuid(value?: string): boolean {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
  );
}

function normalizeLookup(value: string | undefined): string {
  const trimmed = value?.trim();
  if (!trimmed) {
    return "";
  }

  return trimmed
    .toLocaleLowerCase("tr-TR")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ı/g, "i")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .replace(/İ/g, "i")
    .replace(/[^a-z0-9]/g, "");
}

function normalizeStudentRecord(student: Student, fallbackIndex: number): Student {
  const safeStudent = { ...student } as Student & { password?: unknown };
  delete safeStudent.password;
  const name = normalizeOptional(student.name) ?? `Ogrenci ${fallbackIndex + 1}`;
  const username = normalizeOptional(student.username) ?? generateUsernameFromName(name);
  const classLevel = normalizeOptional(student.classLevel) ?? normalizeOptional(student.className);
  const educationLevel =
    normalizeEducationLevel(student.educationLevel) ??
    normalizeEducationLevel(classLevel);
  const parentPhone = normalizeOptional(student.parentPhone) ?? normalizeOptional(student.phone);
  const parentEmail = normalizeOptional(student.parentEmail) ?? normalizeOptional(student.email);
  const status = normalizeStudentStatus(
    student.status,
    student.isActive === false ? "passive" : "active",
  );

  return {
    ...safeStudent,
    id: normalizeOptional(student.id) ?? `legacy-student-${fallbackIndex}`,
    name,
    username,
    className: normalizeOptional(student.className) ?? classLevel,
    classLevel,
    educationLevel,
    parentName: normalizeOptional(student.parentName),
    phone: normalizeOptional(student.phone) ?? parentPhone,
    parentPhone,
    parentEmail,
    email: parentEmail,
    welcomeEmailSentAt: normalizeOptional(student.welcomeEmailSentAt),
    welcomeEmailStatus: normalizeWelcomeEmailStatus(student.welcomeEmailStatus),
    birthDate: normalizeOptional(student.birthDate),
    profileImageUrl: normalizeOptional(student.profileImageUrl),
    isActive: status === "active",
    status,
    educationStatus: student.educationStatus,
    assignmentMode:
      student.assignmentMode === "manual" ||
      student.assignmentMode === "ai_assisted" ||
      student.assignmentMode === "automatic"
        ? student.assignmentMode
        : "automatic",
    createdAt: normalizeOptional(student.createdAt) ?? new Date().toISOString(),
    notes: normalizeOptional(student.notes),
  };
}

function normalizeStudents(students: Student[]): Student[] {
  return students.map((student, index) => normalizeStudentRecord(student, index));
}

function normalizeStudentsWithDemo(students: Student[]): Student[] {
  const normalized = normalizeStudents(students);
  const hasDemo = normalized.some(
    (student) =>
      student.id === DEMO_STUDENT.id || normalizeLookup(student.username) === normalizeLookup(DEMO_STUDENT.username),
  );

  if (hasDemo) {
    return normalized;
  }

  return normalizeStudents([DEMO_STUDENT, ...normalized]);
}

function mapSupabaseRowToStudent(row: Record<string, unknown>): Student {
  const parentEmail =
    typeof row.parent_email === "string"
      ? row.parent_email
      : typeof row.parentEmail === "string"
        ? row.parentEmail
        : typeof row.email === "string"
          ? row.email
          : undefined;

  const mapped: Student = {
    id: String(row.id ?? ""),
    name: String(row.name ?? ""),
    username: String(row.username ?? ""),
    className: typeof row.class_name === "string" ? row.class_name : typeof row.className === "string" ? row.className : undefined,
    classLevel: typeof row.class_level === "string" ? row.class_level : typeof row.classLevel === "string" ? row.classLevel : undefined,
    educationLevel: normalizeEducationLevel(row.education_level ?? row.educationLevel),
    parentName: typeof row.parent_name === "string" ? row.parent_name : typeof row.parentName === "string" ? row.parentName : undefined,
    phone: typeof row.phone === "string" ? row.phone : undefined,
    parentPhone: typeof row.parent_phone === "string" ? row.parent_phone : typeof row.parentPhone === "string" ? row.parentPhone : undefined,
    parentEmail,
    email: parentEmail,
    welcomeEmailSentAt:
      typeof row.welcome_email_sent_at === "string"
        ? row.welcome_email_sent_at
        : typeof row.welcomeEmailSentAt === "string"
          ? row.welcomeEmailSentAt
          : undefined,
    welcomeEmailStatus: normalizeWelcomeEmailStatus(
      row.welcome_email_status ?? row.welcomeEmailStatus,
    ),
    birthDate: typeof row.birth_date === "string" ? row.birth_date : typeof row.birthDate === "string" ? row.birthDate : undefined,
    profileImageUrl:
      typeof row.profile_image_url === "string"
        ? row.profile_image_url
        : typeof row.profileImageUrl === "string"
          ? row.profileImageUrl
          : undefined,
    isActive: typeof row.is_active === "boolean" ? row.is_active : typeof row.isActive === "boolean" ? row.isActive : undefined,
    status: normalizeStudentStatus(
      row.status,
      (typeof row.is_active === "boolean" && !row.is_active) || (typeof row.isActive === "boolean" && !row.isActive)
        ? "passive"
        : "active",
    ),
    educationStatus:
      row.education_status === "general" || row.education_status === "speed-reading"
        ? row.education_status
        : row.educationStatus === "general" || row.educationStatus === "speed-reading"
          ? row.educationStatus
          : undefined,
    assignmentMode:
      row.assignment_mode === "manual" || row.assignment_mode === "ai_assisted" || row.assignment_mode === "automatic"
        ? row.assignment_mode
        : row.assignmentMode === "manual" || row.assignmentMode === "ai_assisted" || row.assignmentMode === "automatic"
          ? row.assignmentMode
          : "automatic",
    educationStartDate:
      typeof row.education_start_date === "string"
        ? row.education_start_date
        : typeof row.educationStartDate === "string"
          ? row.educationStartDate
          : null,
    accessEndDate:
      typeof row.access_end_date === "string"
        ? row.access_end_date
        : typeof row.accessEndDate === "string"
          ? row.accessEndDate
          : null,
    sessionVersion:
      typeof row.session_version === "number" && Number.isFinite(row.session_version)
        ? row.session_version
        : typeof row.sessionVersion === "number" && Number.isFinite(row.sessionVersion)
          ? row.sessionVersion
          : 0,
    lastLoginAt:
      typeof row.last_login_at === "string"
        ? row.last_login_at
        : typeof row.lastLoginAt === "string"
          ? row.lastLoginAt
          : null,
    createdAt:
      typeof row.created_at === "string"
        ? row.created_at
        : typeof row.createdAt === "string"
          ? row.createdAt
          : new Date().toISOString(),
    notes: typeof row.notes === "string" ? row.notes : undefined,
  };

  return normalizeStudentRecord(mapped, 0);
}

export function syncStudentInLocalCache(syncedStudent: Student, previousUsername?: string): void {
  const normalizedSyncedUsername = normalizeLookup(syncedStudent.username);
  const normalizedPreviousUsername = normalizeLookup(previousUsername);
  const currentStudents = getStudents();

  const existingIndex = currentStudents.findIndex((item) => {
    if (isUuid(item.id) && item.id === syncedStudent.id) {
      return true;
    }

    if (normalizeLookup(item.username) === normalizedSyncedUsername) {
      return true;
    }

    if (normalizedPreviousUsername && normalizeLookup(item.username) === normalizedPreviousUsername) {
      return true;
    }

    return false;
  });

  const nextStudents = [...currentStudents];

  if (existingIndex >= 0) {
    nextStudents[existingIndex] = {
      ...nextStudents[existingIndex],
      ...syncedStudent,
    };
  } else {
    nextStudents.unshift(syncedStudent);
  }

  writeStudents(normalizeStudentsWithDemo(nextStudents));

  const currentStudent = getCurrentStudent();
  if (
    currentStudent &&
    (currentStudent.id === syncedStudent.id ||
      normalizeLookup(currentStudent.username) === normalizedSyncedUsername ||
      (normalizedPreviousUsername && normalizeLookup(currentStudent.username) === normalizedPreviousUsername))
  ) {
    setCurrentStudent(syncedStudent);
  }

  const currentUser = getCurrentUser();
  if (
    currentUser?.role === "student" &&
    (normalizeLookup(currentUser.username) === normalizedSyncedUsername ||
      (normalizedPreviousUsername && normalizeLookup(currentUser.username) === normalizedPreviousUsername))
  ) {
    setCurrentUser({
      role: "student",
      username: syncedStudent.username,
      studentId: syncedStudent.id,
      studentName: syncedStudent.name,
    });
  }
}

async function fetchStudentsFromSupabase(): Promise<Student[] | null> {
  try {
    const response = await fetch("/api/admin/students", { credentials: "same-origin", cache: "no-store" });
    if (!response.ok) return null;
    const payload = await response.json() as { students?: Record<string, unknown>[] };
    if (!Array.isArray(payload.students)) return null;
    const rows = payload.students.map((student) => ({
      id: student.id,
      name: student.name,
      username: student.username,
      class_name: student.classLevel,
      parent_name: student.parentName,
      phone: student.parentPhone,
      parent_email: student.parentEmail,
      birth_date: student.birthDate,
      is_active: student.isActive,
      status: student.status,
      education_status: student.educationStatus,
      education_level: student.educationLevel,
      assignment_mode: student.assignmentMode,
      welcome_email_status: student.welcomeEmailStatus,
      welcome_email_sent_at: student.welcomeEmailSentAt,
      education_start_date: student.educationStartDate,
      access_end_date: student.accessEndDate,
      created_at: student.createdAt,
      notes: student.notes,
    }));
    return normalizeStudentsWithDemo(rows.map((row) => mapSupabaseRowToStudent(row)));
  } catch {
    return null;
  }
}

function logStudentSyncFailure(operation: string, code?: string): void {
  console.error("Supabase student sync failed", {
    operation,
    code: code ?? "unknown",
  });
}

async function upsertStudentToSupabase(student: Student, previousUsername?: string): Promise<Student | null> {
  if (!isUuid(student.id)) {
    return null;
  }
  const response = await fetch(`/api/admin/students/${encodeURIComponent(student.id)}`, {
    method: "PATCH",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: student.name,
      username: student.username,
      classLevel: student.classLevel ?? student.className ?? "",
      parentName: student.parentName ?? "",
      parentPhone: student.parentPhone ?? student.phone ?? "",
      parentEmail: student.parentEmail ?? student.email ?? "",
      birthDate: student.birthDate ?? "",
      status: student.status,
      educationStatus: student.educationStatus ?? "general",
      educationLevel: student.educationLevel ?? "",
      notes: student.notes ?? "",
      ...(student.educationStartDate !== undefined ? { educationStartDate: student.educationStartDate ?? "" } : {}),
      ...(student.accessEndDate !== undefined ? { accessEndDate: student.accessEndDate ?? "" } : {}),
    }),
  });
  if (!response.ok) {
    logStudentSyncFailure("secure-update", String(response.status));
    return null;
  }
  const payload = await response.json() as { student?: Record<string, unknown> };
  const row = payload.student;
  if (!row) return null;
  const syncedStudent = mapSupabaseRowToStudent({
    id: row.id, name: row.name, username: row.username, class_name: row.classLevel,
    parent_name: row.parentName, phone: row.parentPhone, parent_email: row.parentEmail,
    birth_date: row.birthDate, is_active: row.isActive, status: row.status,
    education_status: row.educationStatus, education_level: row.educationLevel,
    assignment_mode: row.assignmentMode, welcome_email_status: row.welcomeEmailStatus,
    welcome_email_sent_at: row.welcomeEmailSentAt, education_start_date: row.educationStartDate,
    access_end_date: row.accessEndDate, created_at: row.createdAt, notes: row.notes,
  });
  syncStudentInLocalCache(syncedStudent, normalizeOptional(previousUsername));
  return syncedStudent;
}

function isUsernameTaken(username: string, students: Student[], excludedStudentId?: string): boolean {
  const normalizedUsername = normalizeLookup(username);

  return students.some((student) => {
    if (excludedStudentId && student.id === excludedStudentId) {
      return false;
    }

    return normalizeLookup(student.username) === normalizedUsername;
  });
}

function readStudentsRaw(): Student[] {
  if (!hasWindow()) {
    return [];
  }

  const raw = localStorage.getItem(STUDENTS_STORAGE_KEY);
  if (!raw) {
    return [];
  }

  try {
    const parsed = JSON.parse(raw) as Student[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeStudents(students: Student[]): void {
  if (!hasWindow()) {
    return;
  }

  localStorage.setItem(STUDENTS_STORAGE_KEY, JSON.stringify(students));
}

function ensureInitialStudents(): Student[] {
  const existing = readStudentsRaw();
  if (existing.length > 0) {
    const normalized = normalizeStudents(existing);
    writeStudents(normalized);
    return normalized;
  }

  const seededStudents = [DEMO_STUDENT, ...MOCK_STUDENTS.filter((student) => student.id !== DEMO_STUDENT.id)];
  writeStudents(seededStudents);
  return [...seededStudents];
}

function createStudentId(): string {
  return `std-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
}

export function getStudents(): Student[] {
  const students = normalizeStudentsWithDemo(ensureInitialStudents());
  return [...students].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getStudentsWithRemote(): Promise<Student[]> {
  const remoteStudents = await fetchStudentsFromSupabase();

  if (remoteStudents && remoteStudents.length > 0) {
    writeStudents(remoteStudents);
    return [...remoteStudents].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  return getStudents();
}

export function getStudentById(id: string): Student | null {
  const students = getStudents();
  return students.find((student) => student.id === id) ?? null;
}

export function getStudentByUsername(username: string): Student | null {
  const students = getStudents();
  const normalizedUsername = normalizeLookup(username);

  return students.find((student) => normalizeLookup(student.username) === normalizedUsername) ?? null;
}

export async function getStudentByUsernameWithRemote(username: string): Promise<Student | null> {
  const normalizedUsername = normalizeLookup(username);

  try {
    const response = await fetch(`/api/admin/students?username=${encodeURIComponent(username.trim())}`, { credentials: "same-origin", cache: "no-store" });
    const payload = await response.json() as { students?: Record<string, unknown>[] };
    if (response.ok && payload.students?.[0]) {
      const row = payload.students[0];
      const student = mapSupabaseRowToStudent({
        id: row.id, name: row.name, username: row.username, class_name: row.classLevel,
        parent_name: row.parentName, phone: row.parentPhone, parent_email: row.parentEmail,
        birth_date: row.birthDate, is_active: row.isActive, status: row.status,
        education_status: row.educationStatus, education_level: row.educationLevel,
        assignment_mode: row.assignmentMode, welcome_email_status: row.welcomeEmailStatus,
        welcome_email_sent_at: row.welcomeEmailSentAt, education_start_date: row.educationStartDate,
        access_end_date: row.accessEndDate, created_at: row.createdAt, notes: row.notes,
      });
      const mergedStudents = normalizeStudentsWithDemo([student, ...getStudents().filter((item) => item.id !== student.id)]);
      writeStudents(mergedStudents);

      return student;
    }
  } catch { /* Local cache remains available when the admin API is offline. */ }

  return getStudents().find((student) => normalizeLookup(student.username) === normalizedUsername) ?? null;
}

export function isStudentUsernameAvailable(username: string, excludedStudentId?: string): boolean {
  return !isUsernameTaken(username, getStudents(), excludedStudentId);
}

function buildNewStudent(studentInput: StudentInput): Student {
  const username = studentInput.username.trim();
  const parentEmail =
    normalizeOptional(studentInput.parentEmail) ?? normalizeOptional(studentInput.email);

  return {
    id: createStudentId(),
    name: studentInput.name.trim(),
    username,
    classLevel: normalizeOptional(studentInput.classLevel),
    parentName: normalizeOptional(studentInput.parentName),
    parentPhone: normalizeOptional(studentInput.parentPhone),
    parentEmail,
    email: parentEmail,
    welcomeEmailSentAt: normalizeOptional(studentInput.welcomeEmailSentAt),
    welcomeEmailStatus: normalizeWelcomeEmailStatus(studentInput.welcomeEmailStatus),
    birthDate: normalizeOptional(studentInput.birthDate),
    profileImageUrl: normalizeOptional(studentInput.profileImageUrl),
    status: normalizeStudentStatus(studentInput.status, "active"),
    isActive: normalizeStudentStatus(studentInput.status, "active") === "active",
    educationStatus: studentInput.educationStatus,
    educationLevel: normalizeEducationLevel(studentInput.educationLevel) ?? normalizeEducationLevel(studentInput.classLevel),
    assignmentMode: studentInput.assignmentMode ?? "automatic",
    createdAt: new Date().toISOString(),
    notes: normalizeOptional(studentInput.notes),
  };
}

export function createStudent(studentInput: StudentInput): Student | null {
  const students = getStudents();
  const username = studentInput.username.trim();

  if (isUsernameTaken(username, students)) {
    return null;
  }

  const newStudent = buildNewStudent(studentInput);

  writeStudents([newStudent, ...students]);
  return newStudent;
}

export async function createStudentWithRemote(studentInput: StudentInput): Promise<Student | null> {
  const students = getStudents();
  const username = studentInput.username.trim();

  if (isUsernameTaken(username, students)) {
    return null;
  }

  try {
    const response = await fetch("/api/admin/students", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: studentInput.name, username: studentInput.username, password: studentInput.password,
        classLevel: studentInput.classLevel ?? "", parentName: studentInput.parentName ?? "",
        parentPhone: studentInput.parentPhone ?? "", parentEmail: studentInput.parentEmail ?? studentInput.email ?? "",
        birthDate: studentInput.birthDate ?? "", status: studentInput.status ?? "active",
        educationStatus: studentInput.educationStatus ?? "general", educationLevel: studentInput.educationLevel,
        notes: studentInput.notes ?? "",
      }),
    });
    const payload = await response.json() as { student?: Record<string, unknown> };
    if (!response.ok || !payload.student) return null;
    const row = payload.student;
    const synced = mapSupabaseRowToStudent({
      id: row.id, name: row.name, username: row.username, class_name: row.classLevel,
      parent_name: row.parentName, phone: row.parentPhone, parent_email: row.parentEmail,
      birth_date: row.birthDate, is_active: row.isActive, status: row.status,
      education_status: row.educationStatus, education_level: row.educationLevel,
      assignment_mode: row.assignmentMode, created_at: row.createdAt, notes: row.notes,
    });
    writeStudents([synced, ...students.filter((item) => item.username !== synced.username)]);
    return synced;
  } catch {
    return null;
  }
}

export function updateStudent(id: string, updates: Partial<Omit<Student, "id" | "createdAt">>): Student | null {
  const students = getStudents();
  const studentIndex = students.findIndex((student) => student.id === id);

  if (studentIndex < 0) {
    return null;
  }

  const existingStudent = students[studentIndex];
  const nextUsername = updates.username !== undefined ? updates.username.trim() : existingStudent.username;

  if (isUsernameTaken(nextUsername, students, id)) {
    return null;
  }

  const nextParentEmail =
    updates.parentEmail !== undefined
      ? normalizeOptional(updates.parentEmail)
      : updates.email !== undefined
        ? normalizeOptional(updates.email)
        : existingStudent.parentEmail ?? existingStudent.email;

  const updatedStudent: Student = {
    ...existingStudent,
    ...updates,
    name: normalizeOptional(updates.name) ?? existingStudent.name,
    username: normalizeOptional(updates.username) ?? existingStudent.username,
    classLevel: updates.classLevel !== undefined ? normalizeOptional(updates.classLevel) : existingStudent.classLevel,
    parentName: updates.parentName !== undefined ? normalizeOptional(updates.parentName) : existingStudent.parentName,
    parentPhone: updates.parentPhone !== undefined ? normalizeOptional(updates.parentPhone) : existingStudent.parentPhone,
    parentEmail: nextParentEmail,
    email: nextParentEmail,
    welcomeEmailSentAt:
      updates.welcomeEmailSentAt !== undefined
        ? normalizeOptional(updates.welcomeEmailSentAt)
        : existingStudent.welcomeEmailSentAt,
    welcomeEmailStatus:
      updates.welcomeEmailStatus !== undefined
        ? normalizeWelcomeEmailStatus(updates.welcomeEmailStatus)
        : existingStudent.welcomeEmailStatus,
    birthDate: updates.birthDate !== undefined ? normalizeOptional(updates.birthDate) : existingStudent.birthDate,
    profileImageUrl:
      updates.profileImageUrl !== undefined ? normalizeOptional(updates.profileImageUrl) : existingStudent.profileImageUrl,
    isActive:
      updates.isActive !== undefined
        ? updates.isActive
        : updates.status !== undefined
          ? updates.status === "active"
          : existingStudent.isActive ?? existingStudent.status === "active",
    notes: updates.notes !== undefined ? normalizeOptional(updates.notes) : existingStudent.notes,
    educationLevel:
      updates.educationLevel !== undefined
        ? normalizeEducationLevel(updates.educationLevel)
        : existingStudent.educationLevel,
    assignmentMode:
      updates.assignmentMode !== undefined
        ? updates.assignmentMode
        : existingStudent.assignmentMode ?? "automatic",
  };

  const nextStudents = [...students];
  nextStudents[studentIndex] = updatedStudent;
  writeStudents(nextStudents);
  void upsertStudentToSupabase(updatedStudent, existingStudent.username);

  const currentStudent = getCurrentStudent();
  if (currentStudent?.id === id) {
    setCurrentStudent(updatedStudent);
  }

  return updatedStudent;
}

export async function updateStudentWelcomeEmailStatus(
  id: string,
  welcomeEmailStatus: WelcomeEmailStatus,
  welcomeEmailSentAt?: string,
): Promise<Student | null> {
  const students = getStudents();
  const studentIndex = students.findIndex((student) => student.id === id);

  if (studentIndex < 0) {
    return null;
  }

  const existingStudent = students[studentIndex];
  const normalizedSentAt =
    welcomeEmailStatus === "sent"
      ? normalizeOptional(welcomeEmailSentAt) ?? new Date().toISOString()
      : undefined;
  const updatedStudent: Student = {
    ...existingStudent,
    welcomeEmailSentAt: normalizedSentAt,
    welcomeEmailStatus,
  };
  const nextStudents = [...students];
  nextStudents[studentIndex] = updatedStudent;
  writeStudents(nextStudents);

  const currentStudent = getCurrentStudent();
  if (currentStudent?.id === id) {
    setCurrentStudent(updatedStudent);
  }

  if (!isUuid(existingStudent.id)) return updatedStudent;
  const response = await fetch(`/api/admin/students/${encodeURIComponent(existingStudent.id)}`, {
    method: "PATCH",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ welcomeEmailStatus, welcomeEmailSentAt: normalizedSentAt ?? "" }),
  });
  if (!response.ok) logStudentSyncFailure("update-welcome-email-status", String(response.status));
  return updatedStudent;
}

export function deactivateStudent(id: string): Student | null {
  const updated = updateStudent(id, { status: "passive" });
  if (!updated) {
    return null;
  }

  const currentStudent = getCurrentStudent();
  if (currentStudent?.id === id) {
    clearCurrentStudent();
  }

  return updated;
}

export function activateStudent(id: string): Student | null {
  return updateStudent(id, { status: "active" });
}

export function deleteStudent(id: string): boolean {
  return deactivateStudent(id) !== null;
}

export function removeStudentFromLocalCache(studentId: string): void {
  const nextStudents = getStudents().filter((student) => student.id !== studentId);
  writeStudents(normalizeStudentsWithDemo(nextStudents));

  const currentStudent = getCurrentStudent();
  if (currentStudent?.id === studentId) {
    clearCurrentStudent();
  }
}

export function generateStudentPassword(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const values = new Uint32Array(10);
  globalThis.crypto.getRandomValues(values);
  return Array.from(values, (value) => alphabet[value % alphabet.length]).join("");
}

export function generateUsernameFromName(name: string): string {
  const normalized = name
    .toLocaleLowerCase("tr-TR")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ı/g, "i")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .replace(/[^a-z0-9\s]/g, "")
    .trim()
    .replace(/\s+/g, ".");

  if (!normalized) {
    const values = new Uint32Array(1);
    globalThis.crypto.getRandomValues(values);
    return `ogrenci.${(values[0] % 9000) + 1000}`;
  }

  return normalized;
}

import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import test from "node:test";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceRoot = path.join(repoRoot, "src");
const extensions = [".ts", ".tsx", ".js", ".jsx"];
const sensitiveTables = new Set(["text_library", "question_library", "reading_tests"]);

function sourceFiles(directory) {
  const files = [];
  for (const entry of readdirSync(directory)) {
    const fullPath = path.join(directory, entry);
    if (statSync(fullPath).isDirectory()) files.push(...sourceFiles(fullPath));
    else if (extensions.includes(path.extname(entry))) files.push(fullPath);
  }
  return files;
}

const files = sourceFiles(sourceRoot);
const fileSet = new Set(files.map((file) => path.resolve(file)));

function parse(file) {
  return ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
}

function resolveImport(importer, specifier) {
  const base = specifier.startsWith("@/")
    ? path.join(sourceRoot, specifier.slice(2))
    : specifier.startsWith(".")
      ? path.resolve(path.dirname(importer), specifier)
      : null;
  if (!base) return null;
  return [base, ...extensions.map((extension) => `${base}${extension}`), ...extensions.map((extension) => path.join(base, `index${extension}`))]
    .map((candidate) => path.resolve(candidate))
    .find((candidate) => fileSet.has(candidate)) ?? null;
}

function importsOf(file, sourceFile) {
  const imports = [];
  const add = (specifier) => {
    const resolved = resolveImport(file, specifier);
    if (resolved) imports.push(resolved);
  };
  const visit = (node) => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) add(node.moduleSpecifier.text);
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword && node.arguments[0] && ts.isStringLiteral(node.arguments[0])) add(node.arguments[0].text);
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return imports;
}

function isDirective(sourceFile, directive) {
  return sourceFile.statements.some((statement) =>
    ts.isExpressionStatement(statement) && ts.isStringLiteral(statement.expression) && statement.expression.text === directive,
  );
}

function unwrap(node) {
  while (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isTypeAssertionExpression(node) || ts.isNonNullExpression(node)) node = node.expression;
  return node;
}

function constantsIn(sourceFile) {
  const constants = new Map();
  const evaluate = (node) => {
    node = unwrap(node);
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return [node.text];
    if (ts.isBinaryExpression(node) && [ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken].includes(node.operatorToken.kind)) return [...evaluate(node.left), ...evaluate(node.right)];
    if (ts.isConditionalExpression(node)) return [...evaluate(node.whenTrue), ...evaluate(node.whenFalse)];
    return [];
  };
  const visit = (node) => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) constants.set(node.name.text, evaluate(node.initializer));
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return constants;
}

test("client import graphs do not query protected content tables with Supabase", () => {
  const parsed = new Map(files.map((file) => [path.resolve(file), parse(file)]));
  const pending = [...parsed.entries()].filter(([, source]) => isDirective(source, "use client")).map(([file]) => file);
  const reachable = new Set();
  const parent = new Map(pending.map((file) => [file, null]));

  while (pending.length) {
    const file = pending.pop();
    if (reachable.has(file)) continue;
    reachable.add(file);
    for (const imported of importsOf(file, parsed.get(file))) {
      if (isDirective(parsed.get(imported), "use server")) continue;
      if (!parent.has(imported)) {
        parent.set(imported, file);
        pending.push(imported);
      }
    }
  }

  const violations = [];
  for (const file of reachable) {
    const source = parsed.get(file);
    const constants = constantsIn(source);
    const visit = (node) => {
      if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === "from" && node.arguments[0]) {
        const argument = unwrap(node.arguments[0]);
        const table = ts.isStringLiteral(argument) || ts.isNoSubstitutionTemplateLiteral(argument)
          ? argument.text
          : ts.isIdentifier(argument)
            ? (constants.get(argument.text) ?? []).find((value) => sensitiveTables.has(value))
            : null;
        if (table && sensitiveTables.has(table)) {
          const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
          const chain = [file];
          for (let current = parent.get(file); current; current = parent.get(current)) chain.unshift(current);
          violations.push(`${path.relative(repoRoot, file)}:${line} queries ${table} via ${chain.map((entry) => path.relative(repoRoot, entry)).join(" -> ")}`);
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }

  assert.deepEqual(violations, [], `Move browser table access to a server API:\n${violations.join("\n")}`);
});

test("content table server routes keep privileged reads behind service-role and admin checks", () => {
  const contentRoute = readFileSync(path.join(sourceRoot, "app/api/content-library/route.ts"), "utf8").replace(/\r\n/g, "\n");
  const adminPanelRoute = readFileSync(path.join(sourceRoot, "app/api/admin/idil-panel-data/route.ts"), "utf8").replace(/\r\n/g, "\n");
  const contentDraftRoute = readFileSync(path.join(sourceRoot, "app/api/admin/content-drafts/route.ts"), "utf8").replace(/\r\n/g, "\n");
  const assignmentRepository = readFileSync(path.join(sourceRoot, "lib/assignments/assignmentRepository.ts"), "utf8");
  const summaryStorage = readFileSync(path.join(sourceRoot, "lib/idil-panel/summaryStorage.ts"), "utf8");

  assert.match(contentRoute, /getSupabaseServiceRoleClient\(\)/);
  assert.match(contentRoute, /fetchAllSupabasePages/);
  assert.match(contentRoute, /admin && !isAdminSessionValid\(request\)/);
  assert.match(contentRoute, /if \(!isAdminSessionValid\(request\)\)/);
  assert.match(adminPanelRoute, /tableKey === "texts" \|\| tableKey === "readingTests"[\s\S]*?getSupabaseServiceRoleClient\(\)/);
  assert.match(adminPanelRoute, /fetchAllSupabasePages/);
  assert.match(contentDraftRoute, /return getSupabaseServiceRoleClient\(\)/);
  assert.match(assignmentRepository, /const contentClient = getSupabaseServiceRoleClient\(\)/);
  assert.doesNotMatch(summaryStorage, /\.from\((?:TEXT_LIBRARY_TABLE|READING_TESTS_TABLE)\)/);
});

test("first manual SQL stage revokes the three content tables while retaining RLS", () => {
  const sql = readFileSync(path.join(repoRoot, "supabase/security-rollout/01_content_tables.sql"), "utf8");
  for (const table of ["text_library", "question_library", "reading_tests"]) {
    assert.ok(sql.includes(`public.${table}`), `SQL stage is missing ${table}`);
    assert.ok(sql.includes(`'${table}'`), `column and policy revokes are missing ${table}`);
  }
  assert.match(sql, /revoke all privileges on table[\s\S]*?from anon, public/i);
  assert.match(sql, /alter table public\.text_library enable row level security/i);
  assert.match(sql, /alter table public\.question_library enable row level security/i);
  assert.match(sql, /alter table public\.reading_tests enable row level security/i);
  assert.doesNotMatch(sql, /grant\s+[^;]+\s+to\s+(?:anon|public)/i);
});

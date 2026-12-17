import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { test } from "node:test";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceRoot = path.join(repoRoot, "src");
const extensions = [".ts", ".tsx", ".js", ".jsx"];
const sensitiveTables = new Set([
  "students",
  "exercise_results",
  "daily_assignments",
  "daily_assignment_items",
  "lessons",
  "measurements",
  "question_library",
  "reading_tests",
  "reports",
  "schedules",
  "text_library",
  "courses",
]);

function sourceFiles(directory) {
  const files = [];
  for (const entry of readdirSync(directory)) {
    if (entry === "node_modules") continue;
    const fullPath = path.join(directory, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) files.push(...sourceFiles(fullPath));
    else if (extensions.includes(path.extname(entry))) files.push(fullPath);
  }
  return files;
}

const allFiles = sourceFiles(sourceRoot);
const fileSet = new Set(allFiles.map((file) => path.resolve(file)));

function resolveLocalImport(importer, specifier) {
  let base;
  if (specifier.startsWith("@/")) base = path.join(sourceRoot, specifier.slice(2));
  else if (specifier.startsWith(".")) base = path.resolve(path.dirname(importer), specifier);
  else return null;

  const candidates = [base, ...extensions.map((extension) => `${base}${extension}`), ...extensions.map((extension) => path.join(base, `index${extension}`))];
  return candidates.map((candidate) => path.resolve(candidate)).find((candidate) => fileSet.has(candidate)) ?? null;
}

function parse(file) {
  return ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
}

function importsOf(file, sourceFile) {
  const imports = [];
  const add = (specifier) => {
    const resolved = resolveLocalImport(file, specifier);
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

function isClientEntry(sourceFile) {
  return sourceFile.statements.some((statement) =>
    ts.isExpressionStatement(statement) && ts.isStringLiteral(statement.expression) && statement.expression.text === "use client",
  );
}

function isServerActionModule(sourceFile) {
  return sourceFile.statements.some((statement) =>
    ts.isExpressionStatement(statement) && ts.isStringLiteral(statement.expression) && statement.expression.text === "use server",
  );
}

function unwrap(expression) {
  while (ts.isParenthesizedExpression(expression) || ts.isAsExpression(expression) || ts.isTypeAssertionExpression(expression) || ts.isNonNullExpression(expression)) expression = expression.expression;
  return expression;
}

function constantStrings(sourceFile) {
  const values = new Map();
  const evaluate = (node) => {
    node = unwrap(node);
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return [node.text];
    if (ts.isBinaryExpression(node) && [ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken].includes(node.operatorToken.kind)) return [...evaluate(node.left), ...evaluate(node.right)];
    if (ts.isConditionalExpression(node)) return [...evaluate(node.whenTrue), ...evaluate(node.whenFalse)];
    return [];
  };
  const visit = (node) => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) values.set(node.name.text, evaluate(node.initializer));
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return values;
}

function reachableClientFiles() {
  const parsed = new Map(allFiles.map((file) => [path.resolve(file), parse(file)]));
  const pending = [...parsed.entries()].filter(([, sourceFile]) => isClientEntry(sourceFile)).map(([file]) => file);
  const reachable = new Set();
  const parent = new Map(pending.map((file) => [file, null]));
  while (pending.length) {
    const file = pending.pop();
    if (reachable.has(file)) continue;
    reachable.add(file);
    for (const imported of importsOf(file, parsed.get(file))) {
      // Next.js turns server actions into remote references; their implementation
      // and database imports are not part of the browser bundle.
      if (isServerActionModule(parsed.get(imported))) continue;
      if (!parent.has(imported)) {
        parent.set(imported, file);
        pending.push(imported);
      }
    }
  }
  return { parsed, reachable, parent };
}

function sensitiveFromArgument(argument, constants) {
  argument = unwrap(argument);
  if (ts.isStringLiteral(argument) || ts.isNoSubstitutionTemplateLiteral(argument)) return sensitiveTables.has(argument.text) ? argument.text : null;
  if (ts.isIdentifier(argument)) return (constants.get(argument.text) ?? []).find((value) => sensitiveTables.has(value)) ?? null;
  return null;
}

test("client component import graphs never query sensitive Supabase tables directly", () => {
  const { parsed, reachable, parent } = reachableClientFiles();
  const violations = [];
  for (const file of reachable) {
    const sourceFile = parsed.get(file);
    const constants = constantStrings(sourceFile);
    const visit = (node) => {
      if (
        ts.isCallExpression(node) &&
        ts.isPropertyAccessExpression(node.expression) &&
        node.expression.name.text === "from" &&
        node.arguments.length > 0
      ) {
        const table = sensitiveFromArgument(node.arguments[0], constants);
        if (table) {
          const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
          const chain = [file];
          for (let current = parent.get(file); current; current = parent.get(current)) chain.unshift(current);
          violations.push(`${path.relative(repoRoot, file)}:${line + 1} queries ${table} (via ${chain.map((entry) => path.relative(repoRoot, entry)).join(" -> ")})`);
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(sourceFile);
  }

  assert.deepEqual(violations, [], `Move browser table access to an authenticated server API:\n${violations.join("\n")}`);
});

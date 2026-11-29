import { readdirSync, readFileSync } from "node:fs";
import { extname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

import ts from "typescript";
import { describe, expect, it } from "vitest";

const progressionDirectory = fileURLToPath(new URL(".", import.meta.url));
const moduleExtensions = new Set([
  ".cjs",
  ".cts",
  ".js",
  ".jsx",
  ".mjs",
  ".mts",
  ".ts",
  ".tsx",
]);
const testFilePattern = /\.(?:spec|test)\.[cm]?[jt]sx?$/;
const forbiddenPackages = ["next", "react", "react-dom"];

function findProductionModules(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true })
    .flatMap((entry): string[] => {
      const entryPath = join(directory, entry.name);

      if (entry.isDirectory()) {
        return entry.name === "__tests__" ? [] : findProductionModules(entryPath);
      }

      if (
        !entry.isFile() ||
        !moduleExtensions.has(extname(entry.name)) ||
        testFilePattern.test(entry.name)
      ) {
        return [];
      }

      return [entryPath];
    })
    .sort();
}

function getScriptKind(filePath: string): ts.ScriptKind {
  switch (extname(filePath)) {
    case ".cjs":
    case ".js":
    case ".mjs":
      return ts.ScriptKind.JS;
    case ".jsx":
      return ts.ScriptKind.JSX;
    case ".tsx":
      return ts.ScriptKind.TSX;
    default:
      return ts.ScriptKind.TS;
  }
}

function isForbiddenImport(specifier: string): boolean {
  return forbiddenPackages.some(
    (packageName) =>
      specifier === packageName || specifier.startsWith(`${packageName}/`),
  );
}

function findForbiddenImports(filePath: string): string[] {
  const sourceFile = ts.createSourceFile(
    filePath,
    readFileSync(filePath, "utf8"),
    ts.ScriptTarget.Latest,
    true,
    getScriptKind(filePath),
  );
  const displayPath = `lib/progression/${relative(progressionDirectory, filePath)
    .split(sep)
    .join("/")}`;
  const violations: string[] = [];

  function checkModuleSpecifier(node: ts.Node): void {
    if (!ts.isStringLiteralLike(node) || !isForbiddenImport(node.text)) {
      return;
    }

    const { line, character } = sourceFile.getLineAndCharacterOfPosition(
      node.getStart(sourceFile),
    );
    violations.push(
      `${displayPath}:${line + 1}:${character + 1} imports forbidden framework module "${node.text}"`,
    );
  }

  for (const statement of sourceFile.statements) {
    if (ts.isImportDeclaration(statement)) {
      checkModuleSpecifier(statement.moduleSpecifier);
    } else if (ts.isExportDeclaration(statement) && statement.moduleSpecifier) {
      checkModuleSpecifier(statement.moduleSpecifier);
    } else if (
      ts.isImportEqualsDeclaration(statement) &&
      ts.isExternalModuleReference(statement.moduleReference)
    ) {
      checkModuleSpecifier(statement.moduleReference.expression);
    }
  }

  function visit(node: ts.Node): void {
    if (ts.isCallExpression(node) && node.arguments.length > 0) {
      if (node.expression.kind === ts.SyntaxKind.ImportKeyword) {
        checkModuleSpecifier(node.arguments[0]);
      } else if (
        ts.isIdentifier(node.expression) &&
        node.expression.text === "require"
      ) {
        checkModuleSpecifier(node.arguments[0]);
      }
    }

    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return violations;
}

describe("lib/progression module purity", () => {
  it("contains no React, React DOM, or Next.js imports in production modules", () => {
    const productionModules = findProductionModules(progressionDirectory);

    expect(
      productionModules.length,
      `No production modules found in ${progressionDirectory}`,
    ).toBeGreaterThan(0);

    const violations = productionModules.flatMap(findForbiddenImports);

    expect(
      violations,
      "Remove each reported framework import; progression logic must remain independent of React and Next.js.",
    ).toEqual([]);
  });
});

import { createRequire } from "node:module";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { Readable } from "node:stream";
import ExcelJS from "exceljs";
import { defineConfig, loadConfigFromFile } from "@prisma/config";
import { describe, expect, it } from "vitest";

const excelRequire = createRequire(createRequire(import.meta.url).resolve("exceljs"));

describe("compatibilité des correctifs de sécurité", () => {
  it("conserve les valeurs et formules des fichiers Excel importés et exportés", async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Contrôle");
    sheet.addRow(["Désignation", "Millimes", "Calcul"]);
    sheet.addRow(["Dépense électricité", 123456, { formula: "B2*2", result: 246912 }]);
    const buffer = await workbook.xlsx.writeBuffer();
    const restored = new ExcelJS.Workbook();
    await restored.xlsx.load(buffer);
    expect(restored.worksheets[0].getRow(2).values).toEqual(sheet.getRow(2).values);
  });

  it("lit les classeurs en flux avec la version corrigée d’unzipper", async () => {
    const workbook = new ExcelJS.Workbook();
    workbook.addWorksheet("Contrôle").addRows([["Client", "Millimes"], ["Société d’essai", 123456]]);
    const buffer = await workbook.xlsx.writeBuffer();
    const reader = new ExcelJS.stream.xlsx.WorkbookReader(Readable.from([Buffer.from(buffer)]), {});
    const rows: unknown[] = [];
    for await (const worksheet of reader) {
      for await (const row of worksheet) rows.push(row.values);
    }
    expect(rows).toEqual([[undefined, "Client", "Millimes"], [undefined, "Société d’essai", 123456]]);
  });

  it("empêche une archive ZIP d’écrire dans un répertoire frère", async () => {
    const directory = await mkdtemp(join(tmpdir(), "finbat-zip-security-"));
    try {
      const JSZip = excelRequire("jszip");
      const unzipper = excelRequire("unzipper");
      const zip = new JSZip();
      zip.file("safe.txt", "contenu autorisé");
      zip.file("../dest-evil/escaped.txt", "interdit");
      const buffer = await zip.generateAsync({ type: "nodebuffer" });
      const archive = await unzipper.Open.buffer(buffer);
      await archive.extract({ path: join(directory, "dest") });
      expect(await readFile(join(directory, "dest", "safe.txt"), "utf8")).toBe("contenu autorisé");
      await expect(readFile(join(directory, "dest-evil", "escaped.txt"))).rejects.toMatchObject({ code: "ENOENT" });
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it("charge la configuration Prisma avec les dépendances corrigées", async () => {
    const directory = await mkdtemp(join(tmpdir(), "finbat-prisma-config-"));
    try {
      const schema = resolve("prisma/schema.prisma");
      expect(defineConfig({ schema }).schema).toBe(schema);
      await writeFile(join(directory, "prisma.config.cjs"), `module.exports = { schema: ${JSON.stringify(schema)} };\n`);
      const loaded = await loadConfigFromFile({ configRoot: directory });
      expect(loaded.error).toBeUndefined();
      expect(loaded.config?.schema).toBe(schema);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});

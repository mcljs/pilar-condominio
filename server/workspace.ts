import { constants } from "node:fs";
import {
  mkdir,
  readdir,
  open,
  link,
  unlink,
  writeFile,
  lstat,
  readFile,
} from "node:fs/promises";
import { join, resolve } from "node:path";
import { z } from "zod";
import { validate, type FileCase } from "../src/model.ts";
import { packageTexts } from "../src/inspection.ts";
export type Snapshot = { expediente: string; version: number; file: FileCase };
const stale =
  "La versión cambió. Consulta resumen y vuelve a revisar antes de guardar.";
async function read(path: string, max: number) {
  const handle = await open(
    path,
    constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
  );
  try {
    const info = await handle.stat();
    if (!info.isFile() || info.size > max || info.nlink > 1)
      throw Error("Archivo no admitido o demasiado grande.");
    return await handle.readFile();
  } finally {
    await handle.close();
  }
}
export async function single(path: string): Promise<Snapshot> {
  const file = validate(
    JSON.parse((await read(resolve(path), 50e6)).toString("utf8")),
  );
  return { expediente: file.id, version: 1, file };
}
export async function workspace(path: string) {
  const root = resolve(path);
  const inbox = join(root, "entrada");
  const out = join(root, "salida");
  const data = join(root, "casos");
  for (const dir of [root, inbox, out, data]) {
    await mkdir(dir, { recursive: true, mode: 0o700 });
    if (!(await lstat(dir)).isDirectory())
      throw Error("Usa carpetas locales sin enlaces.");
  }
  async function versions() {
    const map = new Map<string, number>();
    for (const name of await readdir(data)) {
      const match = /^([a-f0-9-]{36})\.(\d+)\.json$/.exec(name);
      if (match && z.uuid().safeParse(match[1]).success)
        map.set(match[1], Math.max(Number(match[2]), map.get(match[1]) || 0));
    }
    return map;
  }
  async function get(expediente: string, version?: number) {
    z.uuid().parse(expediente);
    const latest = (await versions()).get(expediente);
    if (!latest) throw Error("Expediente desconocido.");
    if (version !== undefined && latest !== version) throw Error(stale);
    const v = await single(join(data, expediente + "." + latest + ".json"));
    return { ...v, expediente, version: latest };
  }
  async function put(file: FileCase, old?: Snapshot): Promise<Snapshot> {
    const expediente = old?.expediente || crypto.randomUUID(),
      version = (old?.version || 0) + 1;
    const value = validate(file);
    const json = JSON.stringify(value);
    if (Buffer.byteLength(json) > 50e6)
      throw Error("El expediente supera los 50 MB.");
    const temp = join(data, crypto.randomUUID() + ".tmp");
    await writeFile(temp, json, { mode: 0o600, flag: "wx" });
    try {
      await link(temp, join(data, expediente + "." + version + ".json"));
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "EEXIST") throw Error(stale);
      throw e;
    } finally {
      await unlink(temp);
    }
    return { expediente, version, file: value };
  }
  function input(name: string, pattern: RegExp) {
    if (
      !/^[\p{L}0-9 _.-]{1,180}$/u.test(name) ||
      name.startsWith(".") ||
      !pattern.test(name)
    )
      throw Error("Usa solo el nombre de un archivo de entrada permitido.");
    return join(inbox, name);
  }
  async function importCase(name: string) {
    return put((await single(input(name, /\.json$/i))).file);
  }
  async function text(name: string) {
    const bytes = await read(input(name, /\.(txt|pdf)$/i), 10e6);
    let raw = "";
    if (/\.pdf$/i.test(name)) {
      const pdf = await import("pdfjs-dist/legacy/build/pdf.mjs");
      const task = pdf.getDocument({
        data: new Uint8Array(bytes),
        verbosity: 0,
      });
      try {
        const doc = await task.promise;
        if (doc.numPages > 20) throw Error("El PDF supera las 20 páginas.");
        const pages = [];
        for (let i = 1; i <= doc.numPages; i++) {
          const page = await doc.getPage(i);
          const t = await page.getTextContent();
          pages.push(
            t.items
              .map((s) => ("str" in s ? s.str + (s.hasEOL ? "\n" : " ") : ""))
              .join("")
              .trim(),
          );
        }
        raw = pages.join("\f");
      } finally {
        await task.destroy();
      }
    } else raw = bytes.toString("utf8");
    if (!raw.trim() || raw.length > 24000)
      throw Error(
        "Se requiere texto seleccionable de hasta 24.000 caracteres.",
      );
    return raw;
  }
  async function exportCase(
    s: Snapshot,
    format: "json" | "pdf" | "revision" | "ficha" | "carta",
    id?: string,
  ) {
    const filename =
      s.expediente +
      "-v" +
      s.version +
      "-" +
      crypto.randomUUID().slice(0, 8) +
      "." +
      (format === "revision"
        ? "zip"
        : format === "ficha"
          ? "ficha.pdf"
          : format === "carta"
            ? "carta.pdf"
            : format);
    const dest = join(out, filename);
    let bytes: Uint8Array | string;
    if (format === "json") bytes = JSON.stringify(s.file);
    else if (format === "pdf" || format === "ficha") {
      const { report } = await import("../src/report.ts");
      const blob = await report(
        s.file,
        (path) => readFile(new URL("../public" + path, import.meta.url)),
        format === "ficha",
      );
      bytes = new Uint8Array(await blob.arrayBuffer());
    } else if (format === "carta") {
      const q = s.file.quotes.find((q) => q.id === (id || s.file.selected));
      const letter = q?.letters?.at(-1);
      if (!q || !letter)
        throw Error("Esta oferta aún no tiene una carta de correcciones.");
      const { letterPdf } = await import("../src/letter-pdf.ts");
      bytes = await letterPdf(letter);
    } else {
      const q = s.file.quotes.find((q) => q.id === (id || s.file.selected));
      if (!q) throw Error("Elige una oferta.");
      const { zipSync, strToU8 } = await import("fflate");
      bytes = zipSync(
        Object.fromEntries(
          Object.entries(packageTexts(s.file, q)).map(([k, v]) => [
            k,
            strToU8(v),
          ]),
        ),
      );
    }
    await writeFile(dest, bytes, { flag: "wx", mode: 0o600 });
    return {
      archivo: "salida/" + filename,
      uso: "Privado. El archivo puede incluir datos personales. No compartir automáticamente.",
    };
  }
  return { versions, get, put, importCase, text, exportCase };
}

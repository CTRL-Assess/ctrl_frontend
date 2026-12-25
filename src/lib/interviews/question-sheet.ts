import type { BankArea, BankQuestion, Level, QuestionBank } from "@/types/interview.types";
import { LIMITS, newReference, sameText, toLines } from "./question-bank";

/** CTRL's question bank as a spreadsheet, with a row for each question. */
const COLUMNS = [
  { name: "Reference", key: "reference", is: /^(ref|reference|id)\b/i },
  { name: "Competency or value", key: "area", is: /^(competency|value|area|cvf)/i },
  { name: "Kind", key: "kind", is: /^(kind|type)\b/i },
  { name: "Level", key: "level", is: /^level/i },
  { name: "Question", key: "question", is: /^question/i },
  { name: "Signs of a strong answer", key: "positive", is: /strong|positive/i },
  { name: "Signs of a weak answer", key: "negative", is: /weak|negative/i },
] as const;
type Column = (typeof COLUMNS)[number]["key"];

export const COLUMN_NAMES = COLUMNS.map(({ name }) => name);

/** Excel reads a cell that starts with one of these as a sum. The space stops it, and is taken off again on the way in. */
const asText = (cell: string) => (/^[=+\-@]/.test(cell) ? ` ${cell}` : cell);

export function toRows({ areas, questions }: QuestionBank): string[][] {
  const rows = areas.flatMap(({ id, title, kind }) => {
    const mine = questions.filter(({ areaId }) => areaId === id);
    const area = [title, kind === "value" ? "Value" : "Competency"];
    // An area with no questions still gets a row, so it isn't lost.
    if (mine.length === 0) return [["", ...area, "", "", "", ""]];
    return mine.map((question) => [
      question.id, ...area, question.level === null ? "" : String(question.level), question.text, question.positive.join("\n"), question.negative.join("\n"),
    ]);
  });
  return rows.map((row) => row.map(asText));
}

/** Cells can hold commas, quotes and more than one line. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [[]];
  let cell = "";
  let quoted = false;
  for (let at = 0; at < text.length; at += 1) {
    const letter = text[at];
    if (quoted) {
      if (letter !== '"') cell += letter;
      else if (text[at + 1] === '"') {
        cell += '"';
        at += 1;
      } else quoted = false;
    } else if (letter === '"' && cell === "") quoted = true;
    else if (letter === "," || letter === "\n") {
      rows.at(-1)!.push(cell);
      cell = "";
      if (letter === "\n") rows.push([]);
    } else if (letter !== "\r") cell += letter;
  }
  rows.at(-1)!.push(cell);
  return rows;
}

/** Excel saves some CSV files in an older alphabet. */
function decode(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** The first sheet of an Excel file, or a CSV file. */
export async function readRows(file: File): Promise<string[][]> {
  const bytes = await file.arrayBuffer();
  // Every .xlsx file is a zip, which starts with "PK".
  const [first, second] = new Uint8Array(bytes);
  if (first !== 0x50 || second !== 0x4b) return parseCsv(decode(bytes));
  const { readSheet } = await import("read-excel-file/universal-single-thread");
  return (await readSheet(bytes)).map((row) => row.map((cell) => (cell === null ? "" : String(cell))));
}

export type Merged = { bank: QuestionBank; problems: string[] };

/**
 * Adds what's in the rows to the bank, and updates what's there already. Never
 * removes anything. If any row is wrong, nothing from the file is used.
 */
export function mergeRows(bank: QuestionBank, rows: string[][]): Merged {
  const heading = rows.findIndex((row) => row.some((cell) => cell.trim()));
  const at = new Map<Column, number>();
  for (const { key, is } of COLUMNS) {
    const index = (rows[heading] ?? []).findIndex((cell) => is.test(cell.trim()));
    if (index >= 0) at.set(key, index);
  }
  if (!at.has("area") || !at.has("question")) {
    return { bank, problems: [`The first row needs the column names: ${COLUMN_NAMES.join(", ")}.`] };
  }

  const areas: BankArea[] = [...bank.areas];
  const questions: BankQuestion[] = [...bank.questions];
  const seen = new Set<string>();
  const problems: string[] = [];
  rows.slice(heading + 1).forEach((row, index) => {
    if (!row.some((cell) => cell.trim())) return;
    const cell = (key: Column) => (at.has(key) ? (row[at.get(key)!] ?? "").trim() : "");
    const wrong = (problem: string) => problems.push(`Row ${heading + index + 2}: ${problem}`);

    const title = cell("area");
    if (!title) return wrong("add the competency or value.");
    if (title.length > LIMITS.title) return wrong("the name of the competency or value is too long.");
    const level = /^(?:level\s*)?([123])(?:\.0)?$/i.exec(cell("level"))?.[1];
    if (cell("level") && !level) return wrong(`"${cell("level")}" isn't a level. Use 1, 2 or 3.`);
    const kind = /^c/i.test(cell("kind")) ? "competency" : /^v/i.test(cell("kind")) ? "value" : null;
    if (cell("kind") && !kind) return wrong(`"${cell("kind")}" isn't a kind. Use Competency or Value.`);

    let area = areas.find((one) => sameText(one.title, title));
    if (area && kind && area.kind !== kind) return wrong(`"${area.title}" is already there as a ${area.kind}.`);
    if (!area) {
      if (!kind && !level) return wrong(`say if "${title}" is a Competency or a Value.`);
      area = { id: newReference("area"), kind: kind ?? "competency", title };
      areas.push(area);
    }

    const text = cell("question");
    // Just the area, for a list that comes before the questions.
    if (!text) return cell("reference") || cell("positive") || cell("negative") ? wrong("add the question.") : undefined;
    if (text.length > LIMITS.question) return wrong("the question is too long.");
    if (area.kind === "competency" && !level) return wrong(`"${area.title}" is a competency, so add a level.`);
    if (area.kind === "value" && level) return wrong(`"${area.title}" is a value, so leave the level empty.`);
    const [positive, negative] = [toLines(cell("positive")), toLines(cell("negative"))];
    if (Math.max(positive.length, negative.length) > LIMITS.signs) return wrong(`there can be up to ${LIMITS.signs} signs of each kind.`);
    if ([...positive, ...negative].some((sign) => sign.length > LIMITS.sign)) return wrong("one of the signs is too long.");
    if (cell("reference").length > 80) return wrong("the reference is too long.");

    const about = { areaId: area.id, level: level ? (Number(level) as Level) : null };
    const existing = questions.findIndex((one) =>
      cell("reference") ? one.id === cell("reference") : one.areaId === about.areaId && one.level === about.level && sameText(one.text, text),
    );
    const id = questions[existing]?.id ?? (cell("reference") || newReference("Q"));
    if (seen.has(id)) return wrong("this question is in the file twice.");
    seen.add(id);
    const question = { id, ...about, text, positive, negative };
    if (existing >= 0) questions[existing] = question;
    else questions.push(question);
  });
  if (problems.length === 0 && seen.size === 0 && areas.length === bank.areas.length) problems.push("There's nothing in it to add.");
  return problems.length > 0 ? { bank, problems } : { bank: { areas, questions }, problems };
}

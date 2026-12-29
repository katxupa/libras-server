// Compares this port with the original libras-server.
//   node tests/compare.mjs PASTA_DO_ORIGINAL URL_NODE URL_BLOOD
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { Libras } from "../public/libras.js";

const [folder, nodeUrl, bloodUrl] = process.argv.slice(2);
const original = (file) => import(pathToFileURL(resolve(folder, "src", file)).href);
const { Dictionary } = await original("dictionary.ts");
const { translate } = await original("translate.ts");
const read = (path) => readFile(new URL(`../public/${path}`, import.meta.url));

const bytes = await read("dictionary.json");
const entries = JSON.parse(bytes);
const clips = JSON.parse(await read("clips.json"));
const dictionary = new Dictionary(entries);
const libras = new Libras(await WebAssembly.compile(await read("libras.wasm")), bytes, clips);

const texts = [
  "Eu não tenho contrato.", "Qual é o seu nome? Inspeção-Geral!", "Olá. Qual é o seu nome? Obrigado",
  "O contrato da empresa é válido.", "Na Segunda-feira, eu trabalho 8 horas!", "-olá- a--b guarda-chuva- c - d",
  "Sério?! Sim... não;talvez", "?? . Começa mal", "1.500,50 euros às 14h30", "ÀS ÁGUAS ÊXITO PÔR LINGÜIÇA CORAÇÃO MAÑANA",
  "1.º andar, 2ª porta", "E-mail: rh@empresa.pt / www.site.com", "sem pontuação", "Olá 😀 mundo? \"aspas\" «aspas» (sim)",
  "Trabalho_noturno d'água pão‑de‑ló", "na\u0303o fac\u0327o ação", "Preciso de férias; quando? Amanhã — ou depois…",
  "Ýpsilon Łódź Ångström straße", "Os trabalhadores receberam as contribuições?", "Quanto custa o pão? Quem sabe?",
  "Onde fica a casa dos pais?", "Como você vai?", "Porque não quer ir?", "Vocês podem fazer isso.", "Gosto de música e de livros.",
  "Eu recebo o salário no dia 5.", "Ela tinha dois cães e três gatos.", "Não entendo; não sei.", "Quais são os direitos?",
  "De a o que se é.", "\tEspaços\n\ne linhas\u00a0novas  ", "Feliz aniversário, São Paulo!", "ele fez greve", "日本語 и русский",
];

let checked = 0;
const different = [];
function same(name, got, want) {
  checked++;
  try {
    assert.deepEqual(got, want);
  } catch {
    different.push(name);
    if (different.length <= 8) console.log("DIFERENTE", name, "\n  node ", JSON.stringify(want).slice(0, 400), "\n  blood", JSON.stringify(got).slice(0, 400));
  }
}
const ask = async (base, path, init) => {
  const r = await fetch(base + path, init);
  const type = r.headers.get("content-type");
  const cors = r.headers.get("access-control-allow-origin");
  const body = type?.includes("json") ? await r.json() : Buffer.from(await r.arrayBuffer()).toString("base64");
  return { status: r.status, type, cors, body };
};
const post = (body) => ({ method: "POST", body });

const hasClip = (name) => clips.includes(name);
for (const text of texts) {
  const want = translate(text.trim(), dictionary, hasClip);
  same(`wasm: ${text}`, libras.translate(text), want);
  const init = post(JSON.stringify({ text }));
  same(`http: ${text}`, await ask(bloodUrl, "/api/translate", init), await ask(nodeUrl, "/api/translate", init));
}

// Every gloss and word of the dictionary, a hundred at a time.
const words = [...new Set(entries.flatMap((entry) => [entry.gloss, ...(entry.words ?? [])]))];
for (let i = 0; i < words.length; i += 100) {
  for (const word of words.slice(i, i + 100)) {
    const text = word.slice(0, 2000).trim();
    if (text) same(`palavra: ${text}`, libras.translate(text), translate(text, dictionary, hasClip));
  }
}

for (const path of [
  "/health", "/api/clips", "/api/signs/EU", "/api/signs/n%C3%A3o", "/api/signs/XPTO", "/api/signs/%E0%A4%A", "/api/signs/", "/api/signs/a%2Fb",
  "/", "/preview.html", "/avatar.glb", "/idle.glb", "/signs/eu.glb", "/signs/falta.glb", "/nada", "/%E0%A4%A", "/%2e%2e%2fpackage.json", "/a%00b",
]) {
  if (path === "/") continue; // The original has no index.html.
  same(`GET ${path}`, await ask(bloodUrl, path), await ask(nodeUrl, path));
}
for (const entry of entries.filter((_, i) => i % 200 === 0)) {
  const path = `/api/signs/${encodeURIComponent(entry.gloss)}`;
  same(`GET ${path}`, await ask(bloodUrl, path), await ask(nodeUrl, path));
}
for (const body of ["", "{", "null", "[]", "3", "{}", '{"text":" "}', '{"text":5}', '{"text":null}', `{"text":"${"a".repeat(2000)}"}`,
  `{"text":"${"a".repeat(2001)}"}`, `{"text":"${"😀".repeat(1001)}"}`, `{"text":"${"a".repeat(20000)}"}`, '{"text":"a","text":"b"}', '{"text":"\\ud83d"}']) {
  same(`POST ${body.slice(0, 30)}`, await ask(bloodUrl, "/api/translate", post(body)), await ask(nodeUrl, "/api/translate", post(body)));
}
for (const [method, path] of [["OPTIONS", "/api/signs/EU"], ["OPTIONS", "/x"], ["POST", "/health"], ["DELETE", "/api/clips"], ["PUT", "/x"], ["GET", "/api/translate"]]) {
  same(`${method} ${path}`, await ask(bloodUrl, path, { method }), await ask(nodeUrl, path, { method }));
}

console.log(`${checked} comparações, ${different.length} diferentes`);
if (different.length) console.log(different.slice(0, 40));
process.exitCode = different.length ? 1 : 0;

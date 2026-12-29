// Runs the built public/libras.wasm. First: scripts/build.sh
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { before, describe, it } from "node:test";
import { Libras } from "../public/libras.js";

const read = (path) => readFile(new URL(`../public/${path}`, import.meta.url));

describe("libras.wasm", () => {
  let module;
  let libras;

  before(async () => {
    module = await WebAssembly.compile(await read("libras.wasm"));
    libras = new Libras(module, await read("example-dictionary.json"), ["ola", "eu", "nao"]);
  });

  it("não pede nada ao navegador", () => {
    assert.deepEqual(WebAssembly.Module.imports(module), []);
  });

  it("carrega o dicionário", () => {
    assert.equal(libras.size, 6);
  });

  it("traduz as frases de referência", () => {
    const first = libras.translate("Eu não tenho contrato.");
    assert.deepEqual(first.gloss, ["EU", "TER", "CONTRATO", "NÃO"]);
    assert.deepEqual(first.sentences, [{ text: "Eu não tenho contrato", glossStart: 0, glossEnd: 4 }]);
    const second = libras.translate("Qual é o seu nome? Inspeção-Geral!");
    assert.deepEqual(second.gloss, ["SEU", "NOME", "QUAL", "INSPEÇÃO", "GERAL"]);
  });

  it("marca os gestos com clip", () => {
    const { signs } = libras.translate("Eu sim");
    assert.deepEqual(signs.map((sign) => sign.hasClip), [true, false, false, false]);
  });

  it("dá os erros em português e continua a funcionar", () => {
    assert.throws(() => libras.translate("  "), /Indique o texto/);
    assert.throws(() => libras.translate("a".repeat(2001)), /2000 caracteres/);
    assert.deepEqual(libras.translate("Olá").gloss, ["OLÁ"]);
  });

  it("aguenta respostas maiores do que o espaço reservado", () => {
    const { signs } = libras.translate("abcdefghi ".repeat(200).trim());
    assert.equal(signs.length, 1800);
  });

  it("não perde memória em muitas traduções", () => {
    for (let i = 0; i < 2000; i++) libras.translate("Eu não tenho contrato.");
    assert.equal(libras.translate("Eu").gloss.length, 1);
  });

  it("recusa um dicionário inválido", () => {
    assert.throws(() => new Libras(module, new TextEncoder().encode("{}"), []), /inválido/);
  });
});

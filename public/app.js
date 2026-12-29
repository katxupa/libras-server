// The page: text goes to Blood (WebAssembly), and its signs go to the avatar.
import { Libras } from "./libras.js";

const byId = (id) => document.getElementById(id);
const status = byId("status");

function say(message, kind = "info") {
  status.textContent = message;
  status.dataset.kind = kind;
}

async function get(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`Não foi possível carregar ${path}.`);
  return response;
}

async function loadLibras() {
  // The full dictionary is not in the repository: without it, use the example.
  const dictionary = get("dictionary.json").catch(() => get("example-dictionary.json"));
  const [wasm, bytes, clips] = await Promise.all([
    get("libras.wasm").then((response) => response.arrayBuffer()),
    dictionary.then((response) => response.arrayBuffer()),
    get("clips.json").then((response) => response.json()),
  ]);
  return new Libras(await WebAssembly.compile(wasm), new Uint8Array(bytes), clips);
}

/** The avatar is optional: without it, the page still gives the gloss. */
async function loadAvatar() {
  try {
    const { Avatar } = await import("./avatar.js");
    return await Avatar.load(byId("stage"));
  } catch (error) {
    console.error(error);
    return undefined;
  }
}

function showGloss({ gloss, signs }) {
  const items = gloss.map((word, index) => {
    const item = document.createElement("li");
    item.textContent = word;
    const mine = signs.filter((sign) => sign.glossIndex === index);
    if (!mine.some((sign) => sign.hasClip)) {
      const note = document.createElement("small");
      note.textContent = " (sem animação)";
      item.append(note);
    }
    return item;
  });
  byId("gloss").replaceChildren(...items);
  return items;
}

function mark(items, index) {
  items.forEach((item, i) => item.setAttribute("aria-current", String(i === index)));
}

try {
  const [libras, avatar] = await Promise.all([loadLibras(), loadAvatar()]);
  const ready = `${libras.size.toLocaleString("pt")} gestos no dicionário.`;
  say(avatar ? ready : `${ready} O avatar não carregou: só aparece a glosa.`);
  byId("go").disabled = false;

  byId("speed").addEventListener("input", (event) => {
    if (avatar) avatar.speed = Number(event.target.value);
  });

  byId("form").addEventListener("submit", async (event) => {
    event.preventDefault();
    let translation;
    try {
      translation = libras.translate(byId("text").value);
    } catch (error) {
      say(error.message, "error");
      return;
    }
    const items = showGloss(translation);
    say(items.length ? "" : "Este texto não deu nenhum gesto.");
    if (!avatar) return;
    const finished = await avatar.play(translation.signs, (sign) => mark(items, sign.glossIndex));
    if (finished) mark(items, -1);
  });
} catch (error) {
  console.error(error);
  say(error.message, "error");
}

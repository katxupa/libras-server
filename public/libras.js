// The other half of wasm/exports.blood: gives text to the Blood module and
// reads its answers. Works in the browser and in Node.

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export class Libras {
  #module;
  #sources;
  #wasm;
  #handle;

  /** `module` is a WebAssembly.Module, `dictionary` the JSON as bytes, and
   * `clips` the names of the animations that exist. */
  constructor(module, dictionary, clips) {
    this.#module = module;
    this.#sources = [dictionary, encoder.encode(JSON.stringify(clips))];
    this.#start();
  }

  #start() {
    this.#wasm = new WebAssembly.Instance(this.#module, {}).exports;
    this.#wasm.__wasm_call_ctors?.();
    const [dictionary, clips] = this.#sources.map((bytes) => this.#copyIn(bytes));
    this.#handle = this.#wasm.libras_load(dictionary.at, dictionary.size, clips.at, clips.size);
    this.#free(dictionary);
    this.#free(clips);
    if (this.#handle === 0n) throw new Error("O dicionário é inválido.");
  }

  /** How many signs the dictionary has. */
  get size() {
    return this.#wasm.libras_size(this.#handle) >>> 0;
  }

  /** The translation, with the same shape as `POST /api/translate`. */
  translate(text) {
    let json;
    try {
      json = this.#call(encoder.encode(text));
    } catch (error) {
      // After a trap the instance cannot be trusted: start a new one.
      this.#start();
      throw error;
    }
    const answer = JSON.parse(json);
    if (answer.error) throw new Error(answer.error);
    return answer;
  }

  #call(bytes) {
    const input = this.#copyIn(bytes);
    let output = this.#alloc(65_536);
    let size = this.#ask(input, output);
    if (size > output.size) {
      this.#free(output);
      output = this.#alloc(size);
      size = this.#ask(input, output);
    }
    // Look at the memory only now: it may have moved during the call.
    const json = decoder.decode(new Uint8Array(this.#wasm.memory.buffer, output.at, size));
    this.#free(input);
    this.#free(output);
    return json;
  }

  #ask(input, output) {
    return this.#wasm.libras_translate(this.#handle, input.at, input.size, output.at, output.size) >>> 0;
  }

  #alloc(size) {
    const at = this.#wasm.blood_alloc(Math.max(size, 1), 16) >>> 0;
    if (at === 0) throw new Error("Sem memória.");
    return { at, size };
  }

  #copyIn(bytes) {
    const room = this.#alloc(bytes.length);
    new Uint8Array(this.#wasm.memory.buffer, room.at, bytes.length).set(bytes);
    return room;
  }

  #free({ at, size }) {
    this.#wasm.blood_free(at, Math.max(size, 1));
  }
}

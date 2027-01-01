import assert from "node:assert/strict";
import { classifyZeherCue } from "../scenes/zeher.js";

assert.equal(classifyZeherCue("Akhiyaan mili, jo panah mili"), "gaze");
assert.equal(classifyZeherCue("Tu kadam badha, mera dil badha"), "rose");
assert.equal(classifyZeherCue("Tu pila, kyun haath se jaam bana"), "poison");
assert.equal(classifyZeherCue("Zaalima tu bhatakti hai kahaan"), "distance");
assert.equal(classifyZeherCue("Meri jaan, door tu jaaye"), "distance", "separation should override the affectionate address");
assert.equal(classifyZeherCue("Zakhmon se hai likha tera mera mil jaana"), "scars");
assert.equal(classifyZeherCue("An instrumental interlude"), "verse");
assert.equal(classifyZeherCue(""), "verse");

console.log("Zeher lyric cue classification tests passed.");

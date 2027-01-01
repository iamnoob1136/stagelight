import test from "node:test";
import assert from "node:assert/strict";
import { groupLyricPhrases, buildSingAlongWindow } from "../js/lyric-timeline.js";
const line = (words) => ({ words: words.map(([text, t, end]) => ({ text, t, end })) });
test("groups words across provider line breaks", () => {
  const phrases = groupLyricPhrases([line([["When",1,1.2]]),line([["the",1.2,1.35]]),line([["night",1.35,1.8],["falls,",1.8,2.2]]),line([["we",2.2,2.35],["remember",2.35,3.1]])]);
  assert.equal(phrases.length,1);
  assert.deepEqual(phrases[0].words.map(word=>word.text),["When","the","night","falls,","we","remember"]);
});
test("splits phrases at punctuation and meaningful pauses", () => {
  const phrases = groupLyricPhrases([line([["First.",0,.5],["Second",.55,1]]),line([["thought",1,1.5],["again",3.2,3.7]])]);
  assert.equal(phrases.length,3);
  assert.equal(phrases[0].words[0].text,"First.");
  assert.equal(phrases[2].words[0].text,"again");
});
test("caps long phrases and keeps active word inside its phrase", () => {
  const words = Array.from({length:15},(_,i)=>["w"+i,i*.3,i*.3+.2]);
  const lines = [line(words)];
  assert.deepEqual(groupLyricPhrases(lines,{maxWords:5}).map(p=>p.words.length),[5,5,5]);
  const window = buildSingAlongWindow(lines,0,7);
  assert.equal(window.words[window.activeIndex].text,"w7");
  assert.ok(window.words.every(word=>word.phraseIndex===window.phraseIndex));
});
test("returns an empty window for tracks without words", () => {
  assert.deepEqual(buildSingAlongWindow([],-1,-1),{words:[],activeIndex:-1,start:0,end:0,phraseIndex:-1});
});
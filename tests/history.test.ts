import test from "node:test";
import assert from "node:assert/strict";
import { readPattern, type ReadSample } from "../src/index.js";
const item = (attempt:string, outcome:ReadSample["outcome"]="unchanged",key="a") => ({attempt,outcome,key});
test("a shared observation is counted once and history stops at a different outcome",()=>{
  assert.deepEqual(readPattern([item("3"),item("3"),item("2"),item("1","changed")],"a"),
    {outcome:"unchanged",streak:2,repeated:true});
  assert.equal(readPattern([item("3","shell"),item("2","shell","b"),item("1","shell")],"a").streak,1);
});
test("contradictory and missing identities do not establish repetition",()=>{
  assert.equal(readPattern([item("3"),item("2"),item("3","empty")],"a").streak,0);
  assert.equal(readPattern([item("3"),item("2"),item("2","empty")],"a").streak,1);
  assert.equal(readPattern([item(""),item("2")],"a").outcome,null);
});

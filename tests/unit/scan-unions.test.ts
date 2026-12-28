import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "vitest";
import { scan } from "../../scripts/scan-unions";

function inspect(source: string) {
  mkdirSync(".tmp", { recursive: true });
  const dir = mkdtempSync(resolve(".tmp/unions-"));
  try {
    const config = resolve(dir, "tsconfig.json");
    writeFileSync(
      config,
      JSON.stringify({
        compilerOptions: { strict: true, types: [], jsx: "preserve" },
        files: ["input.tsx"],
      }),
    );
    writeFileSync(resolve(dir, "input.tsx"), source);
    return scan([config]).findings.map(({ expression, missing }) => [
      expression,
      missing,
    ]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("完整分派必须点名新增成员，default 不能替代缺失分支", () => {
  expect(
    inspect(`
 type Action={kind:"a"}|{kind:"b"}|{kind:"c"};
 declare const action:Action, optional:Action|undefined;
 enum Mode { First, Second }
 declare const mode:Mode;
 switch(mode){case Mode.First: break;}
 switch(optional?.kind){case "a":case "b":break;default:break;}
 function run(){
   const kind=action.kind;
   if(kind==="a")return;
   switch(kind){case "b":return;}
 }
 switch(action.kind){case "a":case "b":case "c": break;}
 `),
  ).toEqual([
    ["mode", [1]],
    ["optional?.kind", ["c"]],
    ["kind", ["c"]],
  ]);
});

test("允许守卫、过滤、局部匹配、临时推断和浏览器类型", () => {
  expect(
    inspect(`
 type Level="full"|"minimal";
 declare const level:Level, busy:boolean, request:Request, mode:RequestMode;
 function run(){
   if(busy||level==="minimal")return;
 }
 [level].filter(x=>x==="full");
 const view=<div>{level==="full" && "full"}</div>;
 const temporary=busy?"start":"stop";
 switch(temporary){case "start":break;}
 switch(request.mode){case "navigate":break;}
 switch(mode){case "navigate":break;}
 // 部分匹配：只记录完整模式。
 switch(level){case "full":break;}
 switch(level){case "full":break;}
 `),
  ).toEqual([["level", ["minimal"]]]);
});

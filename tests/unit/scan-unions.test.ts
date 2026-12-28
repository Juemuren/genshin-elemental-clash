import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "vitest";
import { scan } from "../../scripts/scan-unions";

test("按表达式所在位置的类型查找成员比较和缺失的 case", () => {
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
    writeFileSync(
      resolve(dir, "input.tsx"),
      `
 type Action={kind:"a"}|{kind:"b"}|{kind:"c"};
 declare const action:Action, optional:Action|undefined, busy:boolean, n:number, input:unknown;
 enum Mode { First, Second }
 declare const mode:Mode;
 const enabled={a:true,b:false,c:true} satisfies Record<Action["kind"],boolean>;
 function run(){
 if(busy || n===0 || typeof input==="string" || input==="a")return;
 if(!enabled[action.kind])return;
 if("a"===optional?.kind)return;
 if(mode!==Mode.First)return;
 const kind=action.kind;
 if(kind==="a")return;
 const flag=kind==="b";
 switch(kind){case "b":return;case "c":return;}
 }
 switch(action.kind){case "a":case "b":break;default:break;}
 const view=<div>{action.kind==="b" && "b"}</div>;
 [action].map(x=>x.kind==="c"?1:2);
 `,
    );
    const { findings } = scan([config]);
    expect(findings.map((f) => f.expression)).toEqual([
      '"a"===optional?.kind',
      "mode!==Mode.First",
      'kind==="a"',
      'kind==="b"',
      "action.kind",
      'action.kind==="b"',
      'x.kind==="c"',
    ]);
    expect(findings[3]?.values).toEqual(["b", "c"]);
    expect(findings[4]?.missing).toEqual(["c"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

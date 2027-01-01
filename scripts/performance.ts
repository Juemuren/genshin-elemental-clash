import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";
import lighthouse, { type Result } from "lighthouse";
import { launch } from "puppeteer-core";
import { preview } from "vite";

const output = "test-results/performance";

interface Budget {
  metric: string;
  limit: number;
  direction: ">=" | "<=";
  read: (report: Result) => number | null | undefined;
}

const budgets: Budget[] = [
  {
    metric: "Performance",
    limit: 95,
    direction: ">=",
    read: ({ categories }) => {
      const score = categories.performance?.score;
      return score == null ? undefined : score * 100;
    },
  },
  {
    metric: "首屏传输量 (KiB)",
    limit: 250,
    direction: "<=",
    read: ({ audits }) => {
      const bytes = audits["total-byte-weight"]?.numericValue;
      return bytes === undefined ? undefined : bytes / 1024;
    },
  },
  {
    metric: "LCP (ms)",
    limit: 2800,
    direction: "<=",
    read: ({ audits }) => audits["largest-contentful-paint"]?.numericValue,
  },
  {
    metric: "TBT (ms)",
    limit: 200,
    direction: "<=",
    read: ({ audits }) => audits["total-blocking-time"]?.numericValue,
  },
  {
    metric: "CLS",
    limit: 0.1,
    direction: "<=",
    read: ({ audits }) => audits["cumulative-layout-shift"]?.numericValue,
  },
];

async function measure(url: string, round: number) {
  console.log(`Lighthouse 移动端第 ${round} 轮`);
  // 每轮使用独立的浏览器配置，避免上一轮的离线缓存接管页面。
  const browser = await launch({ executablePath: chromium.executablePath() });
  try {
    const page = await browser.newPage();
    const result = await lighthouse(
      url,
      {
        onlyCategories: ["performance"],
        formFactor: "mobile",
        throttlingMethod: "simulate",
        output: "html",
        locale: "zh",
      },
      undefined,
      page,
    );
    assert(
      result && typeof result.report === "string",
      "未生成 Lighthouse 报告",
    );
    const { lhr, report } = result;
    await Promise.all([
      writeFile(`${output}/${round}.html`, report),
      writeFile(`${output}/${round}.json`, JSON.stringify(lhr, null, 2)),
    ]);
    if (lhr.runtimeError) throw new Error(lhr.runtimeError.message);
    await page.waitForSelector(
      'main[data-scene="home"] [data-region="menu"] button',
      {
        visible: true,
        timeout: 5000,
      },
    );
    return lhr;
  } finally {
    await browser.close();
  }
}

function summarize(reports: [Result, Result, Result]) {
  return budgets.map(({ metric, limit, direction, read }) => {
    const values = reports.map((report, index) => {
      const value = read(report);
      assert(
        value != null && Number.isFinite(value),
        `第 ${index + 1} 轮缺少有效的 ${metric}`,
      );
      return value;
    });
    const median = values.toSorted((a, b) => a - b)[1];
    assert(median !== undefined);
    const passed = direction === ">=" ? median >= limit : median <= limit;
    return { metric, values, median, direction, limit, passed };
  });
}

await mkdir(output, { recursive: true });
const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
try {
  const url = server.resolvedUrls?.local[0];
  assert(url);
  const summary = summarize([
    await measure(url, 1),
    await measure(url, 2),
    await measure(url, 3),
  ]);
  await writeFile(`${output}/summary.json`, JSON.stringify(summary, null, 2));
  console.log(`报告目录 ${output}`);
  console.table(
    summary.map(({ metric, values, median, direction, limit, passed }) => ({
      指标: metric,
      三轮结果: values.map((value) => Number(value.toFixed(3))).join(" / "),
      中位数: Number(median.toFixed(3)),
      预算: `${direction} ${limit}`,
      结果: passed ? "通过" : "超出预算",
    })),
  );
  if (summary.some(({ passed }) => !passed)) process.exitCode = 1;
} finally {
  await server.close();
}

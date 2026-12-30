import {
  Panel,
  PanelBody,
  PanelFooter,
  PanelHeader,
  PanelScrollBody,
} from "../../src/ui/components/Panel";

const layout = { width: 480, height: "content", scroll: "body" } as const;
const override = { className: "custom", children: "内容" };
<Panel layout={layout}>
  <PanelHeader>标题</PanelHeader>
  <PanelScrollBody>正文</PanelScrollBody>
</Panel>;
// @ts-expect-error 不能覆盖弹窗定位和留白。
<Panel layout={layout} {...override} />;
// @ts-expect-error 标题栏不接受额外样式。
<PanelHeader {...override} />;
// @ts-expect-error 页面布局应交给正文子元素。
<PanelBody {...override} />;
// @ts-expect-error 滚动方式由组件管理。
<PanelScrollBody {...override} />;
// @ts-expect-error 底栏自行安排操作。
<PanelFooter {...override} />;

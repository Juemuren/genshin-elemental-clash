import { lazy, type ReactNode, Suspense } from "react";
import * as S from "./styles";

const ModeRules = lazy(() => import("./ModeRules"));

export function ModeHeading({
  mode,
  children,
}: {
  mode: string;
  children?: ReactNode;
}) {
  return (
    <S.ModeHeading>
      <h1>
        {mode}
        {children}
      </h1>
      <Suspense fallback={null}>
        <ModeRules key={mode} mode={mode} />
      </Suspense>
      <div
        data-hint-area=""
        css={{
          display: "flex",
          marginLeft: "auto",
          "&:empty": { display: "none" },
        }}
      />
    </S.ModeHeading>
  );
}

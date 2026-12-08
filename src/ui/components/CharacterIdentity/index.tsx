/** @jsxImportSource @emotion/react */
import { css } from "@emotion/react";
import { ElementIcon } from "../ElementIcon";

const identity = css({
  display: "flex",
  alignItems: "center",
  gap: "0.55rem",
});

export function CharacterIdentity({
  element,
  name,
}: {
  element?: string;
  name: string;
}) {
  return (
    <div css={identity}>
      {element && <ElementIcon element={element} />}
      <h2>{name}</h2>
    </div>
  );
}

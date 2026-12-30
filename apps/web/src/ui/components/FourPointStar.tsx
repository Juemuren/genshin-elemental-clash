import type { ExactProps } from "../exactProps";
export function FourPointStar<P>({
  outline = false,
}: ExactProps<{ outline?: boolean }, P>) {
  return (
    <svg
      aria-hidden="true"
      width="1em"
      height="1em"
      viewBox="0 0 64 64"
      fill="currentColor"
      style={{ verticalAlign: "-0.125em" }}
    >
      <path
        fillRule="evenodd"
        d={
          outline
            ? "M32 0Q37 27 64 32Q37 37 32 64Q27 37 0 32Q27 27 32 0ZM32 17Q36 28 47 32Q36 36 32 47Q28 36 17 32Q28 28 32 17Z"
            : "M32 0C37 25 38 27 63 32 38 37 37 39 32 64 27 39 26 37 1 32 26 27 27 25 32 0ZM32 23l6 9-6 9-6-9Z"
        }
      />
    </svg>
  );
}

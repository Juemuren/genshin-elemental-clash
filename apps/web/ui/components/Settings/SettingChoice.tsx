import {
  type SearchProfile,
  type Settings as Stored,
  searchOptions,
  settingSpecs,
  workbenchChoices,
} from "../../../application/settings";
import type { ExactProps } from "../../exactProps";
import { Choice, type ChoicePlacement } from "../Choice";

type Settings = Stored &
  SearchProfile & {
    [K in keyof typeof workbenchChoices]: (typeof workbenchChoices)[K]["values"][number];
  };
type EnumName = {
  [K in keyof Settings]: Settings[K] extends string | number ? K : never;
}[keyof Settings];

const choices: {
  [K in EnumName]: { values: readonly Settings[K][] };
} = {
  ...settingSpecs,
  ...workbenchChoices,
  depth: { values: searchOptions.depth },
  iterations: { values: searchOptions.iterations },
  seconds: { values: searchOptions.seconds },
  exploration: { values: searchOptions.exploration },
};

type SettingProps<K extends EnumName> = {
  name: K;
  placement?: ChoicePlacement;
  disabled?: boolean;
  allowed?: readonly NoInfer<Settings[K]>[];
  label: string;
  value: NoInfer<Settings[K]>;
  format: (value: Settings[K]) => string;
  onChange: (value: Settings[K]) => void;
};

export function SettingChoice<K extends EnumName, P>({
  name,
  placement,
  disabled,
  allowed,
  label,
  value,
  format,
  onChange,
}: ExactProps<SettingProps<K>, P>) {
  return (
    <Choice
      placement={placement}
      disabled={disabled}
      label={label}
      value={value}
      options={choices[name].values
        .filter((key) => !allowed || allowed.includes(key))
        .map((key) => [key, format(key)] as const)}
      onChange={onChange}
    />
  );
}

import {
  type Settings as Stored,
  settingSpecs,
  workbenchChoices,
} from "../../../application/settings";
import { Choice, type ChoicePlacement } from "../Choice";

type Settings = Stored & {
  [K in keyof typeof workbenchChoices]: (typeof workbenchChoices)[K]["values"][number];
};
type EnumName = {
  [K in keyof Settings]: Settings[K] extends string ? K : never;
}[keyof Settings];

const choices: {
  [K in EnumName]: { values: readonly Settings[K][] };
} = { ...settingSpecs, ...workbenchChoices };

export function SettingChoice<K extends EnumName>({
  name,
  placement,
  disabled,
  allowed,
  label,
  value,
  format,
  onChange,
}: {
  name: K;
  placement?: ChoicePlacement;
  disabled?: boolean;
  allowed?: readonly Settings[K][];
  label: string;
  value: NoInfer<Settings[K]>;
  format: (value: Settings[K]) => string;
  onChange: (value: Settings[K]) => void;
}) {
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

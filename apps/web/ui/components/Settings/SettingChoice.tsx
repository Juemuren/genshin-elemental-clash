import { type Settings, settingSpecs } from "../../../application/settings";
import { Choice } from "../Choice";

type EnumName = {
  [K in keyof Settings]: Settings[K] extends string ? K : never;
}[keyof Settings];

const choices: {
  [K in EnumName]: { values: readonly Settings[K][] };
} = settingSpecs;

export function SettingChoice<K extends EnumName>({
  name,
  label,
  value,
  format,
  onChange,
}: {
  name: K;
  label: string;
  value: NoInfer<Settings[K]>;
  format: (value: Settings[K]) => string;
  onChange: (value: Settings[K]) => void;
}) {
  return (
    <Choice
      label={label}
      value={value}
      options={choices[name].values.map((key) => [key, format(key)] as const)}
      onChange={onChange}
    />
  );
}

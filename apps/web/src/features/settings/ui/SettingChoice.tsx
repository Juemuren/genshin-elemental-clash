import {
  bossTarget,
  type SearchProfile,
  type Settings as Stored,
  searchOptions,
  settingSpecs,
  workbenchChoices,
} from "../../../game/preferences";
import type { ExactProps } from "../../../shared/exactProps";
import { Choice, type ChoicePlacement } from "../../../shared/ui/Choice";

type Settings = Stored & {
  bossTarget: Stored["bossKey"]["target"];
} & SearchProfile & {
    [K in keyof typeof workbenchChoices]: (typeof workbenchChoices)[K]["values"][number];
  };
type EnumName = {
  [K in keyof Settings]: Settings[K] extends string | number ? K : never;
}[keyof Settings];

const choices: {
  [K in EnumName]: { values: readonly Settings[K][] };
} = {
  bossTarget,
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

// 模型名称由当前服务提供，不能从静态设置枚举中推导。
export function ModelChoice<P>({
  label,
  placeholder,
  models,
  value,
  onChange,
}: ExactProps<
  {
    label: string;
    placeholder: string;
    models: readonly string[];
    value: string;
    onChange: (value: string) => void;
  },
  P
>) {
  const options = models.map((id) => [id, id] as const);
  if (!models.includes(value)) options.unshift([value, value || placeholder]);
  return (
    <Choice
      placement="anchor"
      label={label}
      value={value}
      options={options}
      onChange={onChange}
    />
  );
}

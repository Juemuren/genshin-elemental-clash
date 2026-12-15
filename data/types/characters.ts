import type { CharacterTemplate, ElementName } from "../dsl";

export interface CharacterInstance {
  id: string;
  template: CharacterTemplate;
  hp: number;
  ap: number;
  sp: number;
  element: ElementName;
  attachedElement?: ElementName;
  status: string[];
  points: Record<string, number>;
  handIds: string[];
  judgeIds: string[];
  equipmentIds: string[];
}

export function loadCharacters(
  templates: Iterable<CharacterTemplate>,
): CharacterInstance[] {
  const counts = new Map<string, number>();
  return Array.from(templates, (template) => {
    const index = (counts.get(template.名称) ?? 0) + 1;
    counts.set(template.名称, index);
    return {
      id: `${template.名称}-${index}`,
      template,
      hp: template.生命点数上限,
      ap: template.行动点数上限,
      sp: 0,
      element:
        typeof template.神之眼属性 === "string"
          ? template.神之眼属性
          : template.神之眼属性[0],
      status: [],
      points: {},
      handIds: [],
      judgeIds: [],
      equipmentIds: [],
    };
  });
}

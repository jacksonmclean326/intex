// Types for the seed command options and their accepted values.
type ArgTypeMap = {
  string: string;
  boolean: boolean;
};

export type OptionDefinition = {
  type: keyof ArgTypeMap;
  description: string;
  short?: string;
};

export function defineOptions<T extends Record<string, OptionDefinition>>(
  options: T
): T {
  return options;
}

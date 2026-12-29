export type FieldType = 'vec4f' | 'mat4x4f' | `array<vec4f, ${number}>`;

export interface StructField {
  readonly name: string;
  readonly type: FieldType;
}

export interface StructLayout {
  readonly wgsl: string;
  readonly floats: number;
  readonly offsets: Readonly<Record<string, number>>;
}

const FLOATS = { vec4f: 4, mat4x4f: 16 } as const;
const floatsOf = (type: FieldType): number => (type === 'vec4f' || type === 'mat4x4f' ? FLOATS[type] : FLOATS.vec4f * Number(/\d+(?=>$)/.exec(type)![0]));

export function defineStruct(name: string, fields: readonly StructField[]): StructLayout {
  const offsets: Record<string, number> = {};
  let floats = 0;
  for (const field of fields) {
    offsets[field.name] = floats;
    floats += floatsOf(field.type);
  }
  const body = fields.map((field) => `  ${field.name}: ${field.type},`).join('\n');
  return { wgsl: `struct ${name} {\n${body}\n}\n`, floats, offsets };
}

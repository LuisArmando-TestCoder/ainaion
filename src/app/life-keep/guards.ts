/** @central Small checks that say whether something read back from the browser really has the shape the code expects. A record changes shape only together with its guard, because the guard is typed by the record. */
import { length, type Quaternion, type Vec3 } from '../../engine/math/index.ts';

export type Guard<Value> = (value: unknown) => value is Value;

export const isNumber: Guard<number> = (value): value is number => Number.isFinite(value);
export const isPlace: Guard<number> = (value): value is number => Number.isInteger(value) && (value as number) >= 0;
export const isBoolean: Guard<boolean> = (value): value is boolean => typeof value === 'boolean';
export const isText: Guard<string> = (value): value is string => typeof value === 'string';
export const isNull: Guard<null> = (value): value is null => value === null;

export const oneOf = <const Name extends string>(...names: readonly Name[]): Guard<Name> => (value): value is Name => names.some((name) => name === value);
export const either = <One, Other>(one: Guard<One>, other: Guard<Other>): Guard<One | Other> => (value): value is One | Other => one(value) || other(value);
export const orNull = <Value>(guard: Guard<Value>): Guard<Value | null> => either(guard, isNull);
export const orAbsent = <Value>(guard: Guard<Value>): Guard<Value | undefined> => (value): value is Value | undefined => value === undefined || guard(value);
export const listOf = <Value>(guard: Guard<Value>): Guard<readonly Value[]> => (value): value is readonly Value[] => Array.isArray(value) && value.every(guard);

export const shapeOf = <Shape extends object>(guards: { readonly [Name in keyof Required<Shape>]: Guard<Shape[Name]> }): Guard<Shape> => (value): value is Shape =>
  typeof value === 'object' && value !== null && !Array.isArray(value) && Object.entries<Guard<unknown>>(guards).every(([name, guard]) => guard((value as Readonly<Record<string, unknown>>)[name]));

export const isVec3: Guard<Vec3> = (value): value is Vec3 => listOf(isNumber)(value) && value.length === 3;
export const isDirection: Guard<Vec3> = (value): value is Vec3 => isVec3(value) && length(value) > 0.5;
export const isQuaternion: Guard<Quaternion> = (value): value is Quaternion => listOf(isNumber)(value) && value.length === 4 && Math.hypot(...value) > 0.5;

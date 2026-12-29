export declare const LOADING_LIMITS: { readonly mark: string; readonly whole: string; readonly freeze: number; readonly scriptArrives: string; readonly slowestShown: number; readonly givesUpMilliseconds: number };
export interface Freeze { readonly at: number; readonly milliseconds: number }
export interface Milestone { readonly name: string; readonly at: number }
export declare function freezesOver(freezes: readonly Freeze[], limit: number, reached: readonly Milestone[]): readonly (Freeze & { readonly during: string })[];
export declare function slowestSteps(worked: Readonly<Record<string, number>>): readonly (readonly [string, number])[];
export interface Program { readonly label: string; readonly from: number; readonly milliseconds: number }
export declare function slowestPrograms(programs: readonly Program[]): readonly Program[];
export declare function hasEnded(seen: { readonly marks: readonly string[]; readonly state: string | undefined }): boolean;

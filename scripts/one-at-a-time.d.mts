export declare const SHARED_MACHINE: { readonly busyShareOfCores: number; readonly lock: string };
export declare function refusal(machine: { readonly platform: string; readonly load: number; readonly cores: number; readonly holder: number | undefined }): string | undefined;
export declare function takeTurn(): void;

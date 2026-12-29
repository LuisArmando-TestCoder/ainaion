/** @central The type of any table of settings shaped like a given one, so a part can be handed another table than the one it was first written with. */
export type SettingsLike<Table> = Table extends number ? number : { readonly [Key in keyof Table]: SettingsLike<Table[Key]> };

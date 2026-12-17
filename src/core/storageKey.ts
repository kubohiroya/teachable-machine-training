// Keys for saved classes and settings. A profile keeps its own, so it cannot overwrite the default page's data.
let scope = '';

export function setStorageScope(profile: string | null): void {
  scope = profile ? `:${profile}` : '';
}

export function scoped(key: string): string {
  return key + scope;
}

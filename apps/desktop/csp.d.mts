export declare const DEFAULT_RELAY_URL: string;
export declare function tauriCsp(): Record<string, string>;
export declare function effectiveCsp(relayUrl?: string): Record<string, string>;
export declare function serializeCsp(csp: Record<string, string>): string;

// The LipidPal server. Fixed in the build; override with EXPO_PUBLIC_API_URL (e.g. a local server while developing).
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'https://cuore.187-124-164-23.sslip.io').replace(/\/+$/, '');

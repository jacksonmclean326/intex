// Ambient declarations let TypeScript understand files handled by the build tools.
declare module '*.html?raw' {
  const value: string;
  export default value;
}

declare module 'leaflet/dist/leaflet-src.esm.js' {
  export * from 'leaflet';
}

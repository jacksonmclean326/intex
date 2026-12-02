declare module '*.html?raw' {
  const value: string;
  export default value;
}

declare module 'leaflet/dist/leaflet-src.esm.js' {
  export * from 'leaflet';
}

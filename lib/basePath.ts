import * as THREE from "three";

/**
 * The site may be served from a sub-path (GitHub Pages: /<repo>). Asset paths in the code are
 * written from the site root ("/textures/…"); withBase() adds the prefix. Three.js loaders get it
 * automatically through the default loading manager.
 */
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export function withBase(url: string): string {
  if (!BASE_PATH || !url.startsWith("/") || url.startsWith(`${BASE_PATH}/`)) return url;
  return BASE_PATH + url;
}

if (BASE_PATH) THREE.DefaultLoadingManager.setURLModifier(withBase);

// The parts of three.js the ZEP badge uses (public/portfolio/badge.js), and
// nothing else, so the page ships about 145 KB gzipped instead of all of it.
//
// The built file is public/portfolio/vendor/three-r187-badge.min.js. To
// rebuild it (after adding a name here, or for a newer three), with three
// and esbuild installed, from the repo root:
//
//   npx esbuild tools/badge-three/entry.mjs --bundle --minify --format=esm
//     --target=es2020 --legal-comments=none
//     --banner:js="// three.js r187, the subset badge.js uses. MIT, (c) 2010-2026 three.js authors. Built from tools/badge-three/entry.mjs."
//     --outfile=public/portfolio/vendor/three-r187-badge.min.js
//
// (one line). three is not a dependency of this repo: nothing here is built
// on deploy, and the vendored file is what the page loads.
export {
  WebGLRenderer, Scene, PerspectiveCamera, DirectionalLight, Color, Vector2, Vector3, Quaternion, Matrix4,
  Shape, Path, ExtrudeGeometry, ShapeGeometry, BufferGeometry, BufferAttribute, PlaneGeometry, TorusGeometry,
  CylinderGeometry, Mesh, Group, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, CanvasTexture,
  DataTexture, PMREMGenerator, CatmullRomCurve3, Raycaster, SRGBColorSpace, NeutralToneMapping, RepeatWrapping,
  ClampToEdgeWrapping, LinearFilter, LinearMipmapLinearFilter, DoubleSide, REVISION
} from "three";

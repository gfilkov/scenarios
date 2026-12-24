// jsm - js bridge
// <script type="module">
  // import { greet } from "./app.js";
  // window.greetFromModule = greet;
// </script>

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
// - using importmap in Play.html

// make them globally available for JS scripts
window.THREE = THREE;
window.OrbitControls = OrbitControls;
window.GLTFLoader = GLTFLoader;
window.SkeletonUtils = SkeletonUtils;

// https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/utils/SkeletonUtils.js


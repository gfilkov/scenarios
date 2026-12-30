//import * as THREE from 'three';
//import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
//import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
//// - using importmap in Play.html

// valid URLs
//https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/loaders/OBJLoader.js
//https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/loaders/GLTFLoader.js

//https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/controls/OrbitControls.js

////// use jsm - js patch:
//loadScriptBySrc('jsdebug/_patch_1.jsm|m', patchCallback);
//function patchCallback() {
//    console.log('jsm - js patch loaded');
//}

//////// One more note: there is always scaling mess. To what size do I scale 3D object?
// Let;s do it logically: 1 unit: 1 m. Table height is 0.8m, apple is about 0.06 - 0.08, etc.

const scenario = "butterflies";
const recordingDisabled = false;
const recordingChecked = false;

const defaultMessage = null;

//#region CONFIG
//const pathTable = 'models/table/';	// local folder (Table.obj)
const tabletopY = 0.8;    // 2.415;    // /=3

//// BANNER
const BANNER_WIDTH = 1.13;      // 3.4;
const BANNER_HEIGHT = 0.73;     // 2.2;
const bannerCenterX = 0.117;    // 0.35;
const bannerCenterZ = 0;

// lights
const dirLtIntensity = 6;
const ambLtIntensity = 20;

// grass pad half-width (minus margin): grass-block-6x8
const GRASS_W = 30; // 88;
const GRASS_H = 20; // 60;
const GRASS_SCALE = 171;    // 512;

const POT_SCALE = 0.67; // 2;
const POT_X = -0.57;    // -1.7; // position on the table
const POT_Z = -0.23;    // - 0.7;

const APPLE_SCALE = 0.005;  // 0.015;
const APPLE_X = -0.57;    // -1.7; // position on the table
const APPLE_Z = 0.3;    // 0.9;

const TREE_SCALE = 2.5; // 8;
const TREE_X = -1.3;    // -4;
const TREE_Z = -0.67;   // -2;

const BUTTERFLY_SCALE = 0.4;    // 1.2;
const appletopY = 0.9;  // 0.903;    // 2.71;
const BUTTERFLY_X = -0.533; // -1.6;
const BUTTERFLY_Z = 0.317;  // 0.95;

const TABLE_SCALE = 0.33;   // make table height natural 0.8

trinketD = 0.1; // trinket D as is, without scaling.

// Loaders
// R2endpoint - defined in Play.html
// const pathbutterfly = R2endpoint + 'Fluttering butterfly.glb';
const pathButterfly = 'models/Fluttering_butterfly-v1.glb'; // v1: version corrected with GLTF Report
const pathPot = '3D-models/flower_in_a_pot.glb';
const pathApple = '3D-models/apple.glb';
const pathTree = '3D-models/AppleTree-v1.glb';
const pathGrass = '3D-models/Grasslawn-v1.glb';
const pathCrow = '3D-models/crow.glb';
const pathTable = 'models/table.glb';
const audioSrc = 'sounds/bird-chirping-in-the-garden-sound-effect.mp3';


//#endregion CONFIG

let scene, camera, renderer;

let butterflies = [];
let butterfly = null;
let pot = null;
let apple = null;
let table = null;
let tree = null;
let grass = null;

let DENSITY = 1;    // to calculate

// assets load counters
let assets = 9;		// raster, pot, grass, apple, table, tree, butterfly, sound + trinkets
let assetsCount = 0;

/////////// butterflys animation
let animations = null;
let mixer = null;
let animationManager;

// To desynchronize butterflies
// I will create 2 animation groups for both animarions (idle and hover).

let animGroupsIdle = [2];
let animGroupsFly = [2];

animGroupsIdle[0] = new THREE.AnimationObjectGroup();
animGroupsIdle[1] = new THREE.AnimationObjectGroup();
animGroupsIdle[0].name = 'animGroupIdle0';
animGroupsIdle[1].name = 'animGroupIdle1';

animGroupsFly[0] = new THREE.AnimationObjectGroup();
animGroupsFly[1] = new THREE.AnimationObjectGroup();
animGroupsFly[0].name = 'animGroupFly0';
animGroupsFly[1].name = 'animGroupFly1';

let mixersIdle = [2];
let mixersFly = [2];

mixersIdle[0] = new THREE.AnimationMixer(animGroupsIdle[0]);
mixersIdle[1] = new THREE.AnimationMixer(animGroupsIdle[1]);

mixersFly[0] = new THREE.AnimationMixer(animGroupsFly[0]);
mixersFly[1] = new THREE.AnimationMixer(animGroupsFly[1]);

let animMgrsIdle = [2];
let animMgrsFly = [2];
///////////

// Set up bounds for butterfly movement
const bounds = {
	min: new THREE.Vector3(-10, 1, -10),
	max: new THREE.Vector3(10, 5, 10)
};

// create an AudioListener and add it to the camera
const listener = new THREE.AudioListener();

// create a global audio source
const audio = new THREE.Audio(listener);

////// Procedural SkyBox
// Create a large sphere geometry
const skyGeometry = new THREE.SphereGeometry(500, 32, 32);

// Create custom shader material
// NB:       #include <colorspace_fragment> // addition necessary for latest THREE versions.
const skyMaterial = new THREE.ShaderMaterial({
    vertexShader: `
    varying vec3 vWorldPosition;
    void main() {
      vec4 worldPosition = modelMatrix * vec4(position, 1.0);
      vWorldPosition = worldPosition.xyz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
    fragmentShader: `
    uniform vec3 skyColor;
    uniform vec3 groundColor;
    uniform float horizonHeight;
    uniform float transitionSharpness;
    
    varying vec3 vWorldPosition;
    
    void main() {
      // Normalize the position to get direction from center
      vec3 dir = normalize(vWorldPosition);
      
      // Calculate blend factor based on vertical direction
      float blend = smoothstep(
        -transitionSharpness, 
        transitionSharpness, 
        dir.y - horizonHeight
      );
      
      // Mix between ground and sky color
      vec3 color = mix(groundColor, skyColor, blend);
      
      gl_FragColor = vec4(color, 1.0);
      #include <colorspace_fragment>
    }
  `,
    uniforms: {
        skyColor: { value: new THREE.Color(0x87CEEB) }, // Sky blue
        groundColor: { value: new THREE.Color(0x004700) }, // 0x7CFC00 - Lawn green
        horizonHeight: { value: 0.0 }, // Ground level (Y=0)
        transitionSharpness: { value: 0.1 } // Controls transition smoothness
    },
    side: THREE.BackSide // Render inside of sphere
});

const skySphere = new THREE.Mesh(skyGeometry, skyMaterial);
// scene.add(skySphere); => init()

// ShowRaster.js:
// NB: uses global rasterParams object (ShowRaster.js). Set other properties if/as needed.
rasterParams.fontFamily = 'LED';	// enforced in this scenario

// NB: let Scenario to define default Magic Word
let magicWord = rasterParams.text;
if (!magicWord)
    magicWord = "BUTTERFLIES";

let myMessage = rasterParams.message ? rasterParams.message : defaultMessage;

//#region LOADERS   // asynchronous, to avoid racing condition mess

async function fetchRasterFromApiAsync({ api, param, slogan } = {}) {
    console.log(`fetchRasterFromApiAsync(${api}, param: ${param}, slogan: ${slogan})`);

    // Resolve the text to send: slogan overrides param.text for multi-slogan scenarios.
    const text = slogan ?? param?.text;
    if (!text) {
        throw new Error('Parameter "text" is required');
    }

    const url = buildRasterUrl(api, param, text);

    const response = await fetch(url);
    if (!response.ok) {
        throw new Error(`Raster API failed: ${response.status} ${response.statusText}`);
    }

    return response.json();
}

function buildRasterUrl(api, param, text) {
    const url = new URL(api);
    url.searchParams.set('text', text);

    // Only forward the params the API understands.
    const passthrough = [
        'align', 'fontFamily', 'fontSize',
        'canvasWidth', 'canvasHeight', 'step',
    ];
    for (const key of passthrough) {
        if (param?.[key] != null) {
            url.searchParams.set(key, param[key]);
        }
    }
    return url.toString();
}

const gltfLoader = new GLTFLoader();
const audioLoader = new THREE.AudioLoader();

// wrap synchronous loader in async func
function loadAsync(loader, url) {
    return new Promise((resolve, reject) => loader.load(url, resolve, undefined, reject));
}

// 1. The two things the trinket needs — processed together, the moment both are ready.
const rasterPromise = fetchRasterFromApiAsync({ api: apiUrl, param: rasterParams, slogan: magicWord });
const butterflyPromise = loadAsync(gltfLoader, pathButterfly);

// 2. The six independent models — each processed the moment it arrives.
const extras = [
    loadAsync(gltfLoader, pathPot).then(gltf => handleModel(gltf.scene, 'Pot')),
    loadAsync(gltfLoader, pathApple).then(gltf => handleModel(gltf.scene, 'Apple')),
    loadAsync(gltfLoader, pathTree).then(gltf => handleModel(gltf.scene, 'Tree')),
    loadAsync(gltfLoader, pathGrass).then(gltf => handleModel(gltf.scene, 'Grass')),
    loadAsync(gltfLoader, pathTable).then(gltf => handleModel(gltf.scene, 'Table')),
    // ...
    loadAsync(audioLoader, audioSrc).then(buffer => handleAudio(buffer)),
];

// 3. Build the trinket layout as soon as raster+butterfly are ready (not waiting for extras).
//const [raster, butterfly] = await Promise.all([rasterPromise, butterflyPromise]);
//const layout = new TrinketLayout({ raster, model: butterfly });
//- Uncaught SyntaxError: await is only valid in async functions and the top level bodies of modules; fix:

async function createLayout() {
    //debugger; // Execution will definitely pause here

    const [result, gltf] = await Promise.all([rasterPromise, butterflyPromise]);

    //debugger; // Pause when callback executes

    raster = result;
    butterfly = gltf.scene;

    // retrieve butterly animations
    if (gltf.animations.length > 0) {
        animations = gltf.animations;

        // Check available animations
        console.log('Available animations:', animations.map(anim => anim.name));
    }

    // rasterCount - required in scenario_three_template::initAll()
    rasterCount = raster.Statistics.TotalPoints;

    checkAssets(assets, ++assetsCount, 'raster');
    checkAssets(assets, ++assetsCount, 'butterfly');

    layout = new TrinketLayout({
        raster: raster,
        rectBanner: { w: BANNER_WIDTH, h: BANNER_HEIGHT },   // centered at origin, XZ plane
        model: butterfly,
        trinketD: trinketD,
        trinketSizeMin: 0.02,  // 2cm
        trinketSizeMax: 0.1,    // 10cm
        density: 1.1,
        visualize: DEBUG,   // true,
        onTrinket: onTrinket
    });
    // ...rest of the processing
}
let layout;
createLayout().catch(err => console.error('Trinket setup failed:', err));

// 4. Optionally wait for extras only if something downstream needs them all.
async function checkExtras() {
    /* const */ results = await Promise.allSettled(extras);

    const failed = results.filter(r => r.status === 'rejected');
    if (failed.length) {
        console.error('Loaders failed:', failed);
        // decide: abort, or continue with what loaded
    }

    // debugger;

    [pot, apple, tree, grass, table/* ... */] = results.map(r => r.status === 'fulfilled' ? r.value : null);
}
let results;
checkExtras().catch(err => console.error('checkExtras() failed:', err));

// poor man async: loadTrinkets requires table and layout
waitAndCall(
    [() => table, () => layout],
    loadTrinkets,
    20,
    1000
);

// models handlers
function handleModel(model, name) {
    model.name = name;
    model.userData.isSelectableRoot = true;
    model.traverse(child => {
        if (child.isMesh) { child.castShadow = true; child.receiveShadow = true; }
    });
    checkAssets(assets, ++assetsCount, name);
    return model;
}

function handleAudio(buffer) {
    audio.setBuffer(buffer);
    audio.setLoop(true);
    checkAssets(assets, ++assetsCount, 'Audio');
}

//#endregion LOADERS

// 1-off, not in loaders, but treated as asset, because it runs long.
// because of isOverTable() it requires scene and table.
function loadTrinkets() {
    console.log(scenario + ': loadTrinkets()');
    createCanvases();

    // Init scene
    scene = new THREE.Scene();
    setTable(); // add table to probe it

    setLayout();
    checkAssets(assets, ++assetsCount, 'Trinkets'); // ### TEST
}


function setLayout() {
    console.log(scenario + ': setLayout()');

    // test translations
    layout.setPosition(0.067, tabletopY + 0.0005, 0);   // a wee bit to the right, away from flower pot
    //layout.setRotation(Math.PI / 4, 0, 0);

    // handle butterflies out of table: visible = false? animation = 'hover'?
    layout.trinkets.forEach((trinket) => {
        // param: idx or object
        // TrinketLayout.getTrinketWorldPosition(which, target = new THREE.Vector3())
        trinket.userData.target = layout.getTrinketWorldPosition(trinket);

        // for using on the 'home' stage to select animation: idle or hover
        trinket.userData.overTable = isOverTable(trinket);
    });

    shuffle(layout.trinkets);

    layout.addTo(scene);
}

// {function(THREE.Object3D, Object, TrinketLayout):void}
let idx = 0;
function onTrinket(trinket, params, myLayout) {
    // params: {X, Y, iChar, iLine, iPoint, scale, /* world params: */ wx, wz}
    //console.log(`X: ${params.X}, Y: ${params.Y}, iChar: ${params.iChar}, iLine: ${params.iLine}, iPoint: ${params.iPoint},
    //    scale: ${params.scale}, wx: ${params.wx}, wy: ${params.wy}, wz: ${params.wz}`);   // DEBUG

    trinket.name = `butterfly_${params.iChar}_${params.iPoint}`;
    trinket.userData.idx = idx++;

    // mow::random(min, max)
    trinket.rotation.y = random(-Math.PI, Math.PI);
}

let canvas = null, overlayCanvas = null, container = null;	// overlayContext - do not reuse, create on the fly
// Why it is not that bad: I am not using context (drawind) on each frame, but only as necessary.

// called from MoW_templates::checkAssets()
let trinkets;
let bannerPos = new THREE.Vector3(bannerCenterX, tabletopY, 0);


//#region FRAMEWORK
// init is called from MoW_templates() when all assets are loaded
let composer = null;    // for debug

function init() {
    console.log(scenario + ': init()');

    //// ### had to move to loadTrinkets() to account for long-running layout()
    //createCanvases();

    //// Init scene
    //scene = new THREE.Scene();
    ////

    scene.background = new THREE.Color(0xe0e0e0);
    //scene.fog = new THREE.Fog(0xe0e0e0, 1, 20);

    // White directional light at half intensity shining from the top.
    directionalLight = new THREE.DirectionalLight(0xffffff);
    directionalLight.intensity = dirLtIntensity;
    directionalLight.position.set(10, 10, 10);
    directionalLight.castShadow = true;
    scene.add(directionalLight);

    ////////////// DeepSeek
    // Adjust shadow camera properties.
    // (Otherwise the scene will have smaller limited shadowed rect and no shadows outside the rect)
    directionalLight.shadow.camera.left = -60;  // Adjust as needed
    directionalLight.shadow.camera.right = 60;
    directionalLight.shadow.camera.top = 60;
    directionalLight.shadow.camera.bottom = -60;
    directionalLight.shadow.camera.near = 0.1;
    directionalLight.shadow.camera.far = 100;  // Adjust based on your scene size

    // Optional: Increase shadow map resolution for better quality
    directionalLight.shadow.mapSize.width = 2048;
    directionalLight.shadow.mapSize.height = 2048;

    directionalLight.shadow.bias = -0.0001;          // Reduce shadow acne, adjust slightly based on effect
    directionalLight.shadow.normalBias = 0.01;       // Improve self-shadowing artifacts on curved surfaces (like apples)
    directionalLight.shadow.radius = 2;              // Increase softness (new PCFShadowMap controls softness via radius)

    /////
    //const shadowHelper = new THREE.CameraHelper(directionalLight.shadow.camera);
    //scene.add(shadowHelper);
    //////////////

    // AmbientLight( color : Integer, intensity : Float )	// intensity default: 1
    ambientLight = new THREE.AmbientLight(0x404040); // soft white light
    ambientLight.intensity = ambLtIntensity;
    scene.add(ambientLight);

    scene.add(skySphere);

    // Init camera (PerspectiveCamera)
    camera = new THREE.PerspectiveCamera(
        75,
        16 / 9,	//window.innerWidth / window.innerHeight,
        0.1,
        1000
    );

    camera.position.set(1.3, 1.3, 1.3); // (4.0, 4.0, 4.0)
    camera.add(listener);

    // Init renderer: use pre-created canvas
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true });
    renderer.outputEncoding = THREE.sRGBEncoding;

    // SHADOWS!
    renderer.shadowMap.enabled = true;
    //renderer.shadowMap.type = THREE.PCFSoftShadowMap; // default THREE.PCFShadowMap

    // Set size (whole window)
    renderer.setSize(gameWidth, gameHeight);

    // black -> transparent
    // renderer.setClearColor(0xffffff, 0);

    //controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.target.set(0, 1, 0);

    setGrass();
    // setTable();    //// had to move to loadTrinkets()
    setPot();
    setApple();
    setTree();
    setButterfly();

    //setLayout();    // can't run it before [Play] button because the secne and raycaster are required. Hence some delay on [Play]

    ////// init camera params
    //camera.userData.elapsedTime = 0;
    //camera.userData.actionTime = 2;
    //camera.userData.stage = 0;
    //camera.userData.pos0 = new THREE.Vector3();
    //camera.userData.pos1 = new THREE.Vector3();
    //camera.userData.tgt0 = new THREE.Vector3();
    //camera.userData.tgt1 = new THREE.Vector3();
    ////

    animMgrsIdle[0] = new AnimationManager(mixersIdle[0], animations);
    animMgrsIdle[1] = new AnimationManager(mixersIdle[1], animations);
    animMgrsFly[0] = new AnimationManager(mixersFly[0], animations);
    animMgrsFly[1] = new AnimationManager(mixersFly[1], animations);

    switchAnimation(animMgrsIdle[0], 'idle', 0);   // turn animation for the group once. Then just move trinkets between the groups.
    switchAnimation(animMgrsIdle[1], 'idle', 0);
    switchAnimation(animMgrsFly[0], 'hover', 0);
    switchAnimation(animMgrsFly[1], 'hover', 0);

    if (DEBUG) {
        scene.add(new THREE.AxesHelper(5));

        gfAxesHelper = new GfAxesHelper();
        gfAxesHelper.addToScene(scene);

        const size = 10;
        const divisions = 10;

        const gridHelper = new THREE.GridHelper(size, divisions);
        scene.add(gridHelper);

        let src = "https://cdn.jsdelivr.net/npm/dat.gui@0.7.9/build/dat.gui.min.js";
        loadScriptBySrc(src, ongui); // gfloader.js
        function ongui() {
            loadScriptBySrc('jsdebug/SceneComposer.js', callback);
        }
        function callback() {
            // constructor(scene, camera, renderer, ownloop = false)	// use own internal loop
            composer = new SceneComposer(scene, camera, renderer);	// default: external loop
            composer.callback = hitCallback;
        }
    }
}

// called from scenario_three_template::initAll(); returns bool initialized
function initAllCustom() {
    console.log(scenario + ': initAllCustom()');

    let ready = true;

    if (undefined === canvas) {
        canvas = $('canvas')[0];
        ready = false;
    }

    return ready;
}

function render(timestamp) {
    // 1. Must call update first and pass in the timestamp provided by rAF (requestAnimationFrame callback)
    // timer.update(timestamp); // incompatibility?
    timer.update(); // NB: call it right away: it updates internal counters with 'delta from last call (frame)'

    // 2. Get the time delta (in seconds), us
    const delta = Math.min(timer.getDelta(), 0.1); // safeDelta to prevent physics from blowing up or animations jumping

    // 3. Your update logic
    update(delta);

    /////  METRICS
    let t0 = performance.now();

    renderer.render(scene, camera);

    let dt = performance.now() - t0;
}

//#endregion FRAMEWORK

//#region SCENARIO
// scenario-specific
// ### DEBUG stage: -1
let stage = -1; // 0;
function update(delta) {
    // For example: mixer.update(delta); or object.rotation.y += delta;

    // animation
    if (butterfly.mixer) butterfly.mixer.update(delta * 2);

    // de-synchronize mixers
    mixersIdle[0].update(delta * 2);
    mixersIdle[1].update(delta * 2.641);

    mixersFly[0].update(delta * 1.71);
    mixersFly[1].update(delta * 2);

    composer?.update();

    ///////    butterfly.mixer.update(delta);

    //for (const butterfly of butterflies) {
    //    butterfly.controller.update(delta);  // butterfly.controller is missing in clones
    //}

    debugUpdate(delta);

    if (butterflyController) {
        butterflyController.update(delta);
        butterflyController.applyToMeshes(layout.trinkets);
    }

    /////  METRICS
    let xC = renderer.info.render.calls;
    let xT = renderer.info.render.triangles;
    let xX = renderer.info.memory.textures;

}

let butterflyController;
function debugUpdate(delta) {
    switch (stage) {
        // test ButterflyController
        case 0:
            // let buttrflies fly freely; init controller
            const bounds = {
                min: new THREE.Vector3(-3, tabletopY, -3),
                max: new THREE.Vector3(3, 4, 3),
            };

            butterflyController = new ButterflyController(layout.trinkets.length, bounds);

            stage++;
            break;
        case 1:
            // wait for manual stage increment ('s')
            break;
        case 2:
            // set targets
            for (let i = 0; i < layout.trinkets.length; i++) {
                let target = layout.trinkets[i].userData.target;
                butterflyController.setTarget(i, target.x, target.y, target.z);
            }

            stage++;
            break;
    }
}

function setGrass() {
    console.log(scenario + ': setGrass()');

    // grass-block-6x8
    grass.scale.set(2 * GRASS_SCALE, 1, GRASS_SCALE);
    grass.position.z = -0.4;

    scene.add(grass);
}

function setTable() {
    console.log(scenario + ': setTable()');

    table.scale.set(TABLE_SCALE, TABLE_SCALE, TABLE_SCALE);

    // change cloth color
    table.traverse((child) => {
        if (child.isMesh) {
            if (child.name.includes('cloth')) {
                child.material.color.setHex(0x00ff00);
            }
        }
    });

    scene.add(table);
}

function setPot() {
    console.log(scenario + ': setPot()');

    pot.scale.set(POT_SCALE, POT_SCALE, POT_SCALE);
    pot.position.y = tabletopY;
    pot.position.x = POT_X;
    pot.position.z = POT_Z;

    scene.add(pot);
}

function setApple() {
    console.log(scenario + ': setApple()');
  
    apple.scale.set(APPLE_SCALE, APPLE_SCALE, APPLE_SCALE);
    apple.position.y = tabletopY;
    apple.position.x = APPLE_X;
    apple.position.z = APPLE_Z;

    scene.add(apple);
}

function setTree() {
    console.log(scenario + ': setTree()');

    tree.position.x = TREE_X;
    tree.position.z = TREE_Z;
    tree.scale.set(TREE_SCALE, TREE_SCALE, TREE_SCALE);

    scene.add(tree);
}

function setButterfly() {
    console.log(scenario + ': setButterfly()');

    // single one as teaser
    // 1st: measure trinketD, no scaling
    butterfly.scale.set(BUTTERFLY_SCALE, BUTTERFLY_SCALE, BUTTERFLY_SCALE);
    butterfly.rotation.y = Math.PI / 2;

    // Set up animations
    animClipIdle = animations[1];   // array filled in loadGltfModel(butterfly)
    animClipHover = animations[0];

    butterfly.mixer = new THREE.AnimationMixer(butterfly);
    butterfly.mixer.clipAction(animClipIdle).play();

    butterfly.position.set(BUTTERFLY_X, appletopY, BUTTERFLY_Z);

    scene.add(butterfly);

    //// DEBUG
    butterfly.traverse(child => {
        if (child.isMesh) { console.log(`type: ${child.type} name: ${child.name}`); }
    });
}

// find if trinket is on or above the table
// 1. Setup Raycaster
const raycaster = new THREE.Raycaster();    // reusable

const downDirection = new THREE.Vector3(0, -1, 0); // World Down
function isOverTable(trinket) {
    // 2. Get the Object's World Position
    // (Do not use object.position if it is a child of another object)
    const worldPosition = new THREE.Vector3();
    trinket.getWorldPosition(worldPosition);

    // getTrinketWorldPosition(which, target = new THREE.Vector3())
    const pos = layout.getTrinketWorldPosition(trinket);

    // ### compare worldPosition and pos; reuse pos version

    // 3. Set the Ray: Origin = Object, Direction = Down
    raycaster.set(worldPosition, downDirection);

    // 4. Check for intersections (e.g., with a ground mesh)
    // const intersects = raycaster.intersectObject(table /* groundMesh */);   // 0 !?

    //.intersectObjects( objects : Array.<Object3D>, recursive : boolean, intersects : Array.<Raycaster~Intersection> ) : Array.<Raycaster~Intersection>
    const intersects = raycaster.intersectObjects(scene.children, true);

    const tables = intersects.filter(i => i.object.name === "table");

    return tables.length > 0;
}

// optional (debug) callback for SceneComposer.selectObject(): callback(Object3D object, Vector3D point)
function hitCallback(object, point) {
    const overTable = isOverTable(object);
    const sx = point.x.toFixed(2);
    const sy = point.y.toFixed(2);
    const sz = point.x.toFixed(2);
    console.log(`object: ${object.name} hitPoint: (${sx}, ${sy}, ${sz}) overTable: ${overTable}`);
}

//#endregion SCENARIO

//#region TEST
document.addEventListener("keydown", onDocumentKeyDown, false);

function onDocumentKeyDown(event) {
    //switch (event.keyCode) {  // deprecated
    switch (event.key) {
        case ' ':	// space
            let vis = layout.debugQuads.banner.visible;
            layout.setVisualize(!vis); // toggle
            break;

        case 'a':
            testAGswitch();
            break;

        case 's':   // for debugUpdate()
            stage++;
            break;
    }
}

// test animation groups switching per trinket
function testAGswitch() {
    // if anim groups empty yet, turn on hover
    if (animGroupsFly[0]._objects.length == 0) {
        // if all empty, or just fly is empty: to fly
        for (let i = 0; i < layout.trinkets.length; i++) {
            let ai = layout.trinkets[i].userData.idx % 2;   // anim index: 0, 1
            moveToAnimationGroup(layout.trinkets[i], animGroupsFly[ai]);
        }
    }
    else {
        // if fly not empty: to idle
        for (let i = 0; i < layout.trinkets.length; i++) {
            let ai = layout.trinkets[i].userData.idx % 2;   // anim index: 0, 1
            moveToAnimationGroup(layout.trinkets[i], animGroupsIdle[ai]);
        }
    }
}
//#endregion TEST


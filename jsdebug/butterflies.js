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

const scenario = "butterflies";
const recordingDisabled = false;
const recordingChecked = false;

const defaultMessage = null;

//#region CONFIG
//const pathTable = 'models/table/';	// local folder (Table.obj)
const tabletopY = 2.415;    // 2.444;

//// BANNER
const BANNER_WIDTH = 3.4;
const BANNER_HEIGHT = 2.2;
const bannerCenterX = 0.35;
const bannerCenterZ = 0;

// lights
const dirLtIntensity = 6;   // 8;   // 1;
const ambLtIntensity = 20;  //32;   //2;

// grass pad half-width (minus margin): grass-block-6x8
const GRASS_W = 88;
const GRASS_H = 60;
const GRASS_SCALE = 512;

const POT_SCALE = 2;
const POT_X = -1.7; // position on the table
const POT_Z = - 0.7;

const APPLE_SCALE = 0.015;
const APPLE_X = -1.7; // position on the table
const APPLE_Z = 0.9;

const TREE_SCALE = 8;
const TREE_X = -4;
const TREE_Z = -2;

const BUTTERFLY_SCALE = 1.2;    // to remove
const appletopY = 2.71;
const BUTTERFLY_X = -1.6;
const BUTTERFLY_Z = 0.95;
const BUTTERFLY_SPEED = 6;	// base speed of motion

trinketD = 0.1;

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
let assets = 8;		// raster, pot, grass, apple, table, tree, butterfly, sound
let assetsCount = 0;

/////////// butterflys animation
let animations = null;
let mixer = null;
let animationManager;

// To desynchronize butterflies
// I will create 2 animation groups for both animarions (idle and hover).
const animGroupIdle1 = new THREE.AnimationObjectGroup();
const animGroupIdle2 = new THREE.AnimationObjectGroup();

let animGroupsIdle = [];

const animGroupFly1 = new THREE.AnimationObjectGroup();
const animGroupFly2 = new THREE.AnimationObjectGroup();

// big issues with passing trinkets between groups. 1st thing: identify them for viewing in debugger:
animGroupIdle1.name = 'animGroupIdle1';
animGroupIdle2.name = 'animGroupIdle2';
animGroupFly1.name = 'animGroupFly1';
animGroupFly2.name = 'animGroupFly2';

const mixerIdle1 = new THREE.AnimationMixer(animGroupIdle1);
const mixerIdle2 = new THREE.AnimationMixer(animGroupIdle2);

const mixerFly1 = new THREE.AnimationMixer(animGroupFly1);
const mixerFly2 = new THREE.AnimationMixer(animGroupFly2);

let animMgrIdle1 = null;
let animMgrIdle2 = null;

let animMgrFly1 = null;
let animMgrFly2 = null;

// NB: Keep your own reference lists
const idleTrinkets1 = new Set(); // Set is good for easy add/remove
const idleTrinkets2 = new Set();
const flyTrinkets1 = new Set();
const flyTrinkets2 = new Set();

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
        trinketSizeMin: 0.06,	// 0.15,	// restriction does not work!?
        trinketSizeMax: 0.3,	// 0.6,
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

function setLayout() {
    // test translations
    layout.setPosition(0.2, tabletopY + 0.01, 0);   // a wee bit to the right, away from flower pot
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

////////// move above to loades section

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

    // Back to old good container DIV with canvases inside.
    // Advantage: easier and more logical to center single DIV than multiple canvases.

    // Create container DIV, create canvas and overlayCanvas inside container
    // NB: overlayCanvas is event-transparent by default. scenario_three_templates::setOverlayInteractive(overlayCanvas, interactive);
    createCanvases();

    // Init scene
    scene = new THREE.Scene();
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

    camera.position.set(4.0, 4.0, 4.0);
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
    setTable();
    setPot();
    setApple();
    setTree();
    setButterflies();

    setLayout();    // can't run it before [Play] button because the scne and raycaster are required. Hence some delay on [Play]

    //////// Brilliant DeepSeek suggestion:
    //// whenReady(() => stone, setStones); etc
    //// did not work, alas, when I on purpose set wrong assets counter. Leave it as it is for now.

    ////// init camera params
    //camera.userData.elapsedTime = 0;
    //camera.userData.actionTime = 2;
    //camera.userData.stage = 0;
    //camera.userData.pos0 = new THREE.Vector3();
    //camera.userData.pos1 = new THREE.Vector3();
    //camera.userData.tgt0 = new THREE.Vector3();
    //camera.userData.tgt1 = new THREE.Vector3();
    ////

    //// ### overlayCanvas.style.zIndex = "10";

    animMgrIdle1 = new AnimationManager(mixerIdle1, animations);
    animMgrIdle2 = new AnimationManager(mixerIdle2, animations);
    animMgrFly1 = new AnimationManager(mixerFly1, animations);
    animMgrFly2 = new AnimationManager(mixerFly2, animations);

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

    // loadingIndicator.hide();    // set in mow_template (does not show!?)

    //// ### DEBUG: move to update(stage)
    switchAnimation(animationManager, 'idle', 0);	// AnimationManager.js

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

    renderer.render(scene, camera);
}

//#endregion FRAMEWORK

//#region SCENARIO
// scenario-specific
// ### DEBUG stage: -1
let stage = -1; // 0;
function update(delta) {
    // For example: mixer.update(delta); or object.rotation.y += delta;

    // animation
    if (mixer) mixer.update(delta * 2);

    // de-synchronize mixers
    if (mixerIdle1) mixerIdle1.update(delta);
    if (mixerIdle2) mixerIdle2.update(delta * 1.321);

    if (mixerFly1) mixerFly1.update(delta * 1.71);
    if (mixerFly2) mixerFly2.update(delta * 2);

    composer?.update();

    ///////    butterfly.mixer.update(delta);

    //for (const butterfly of butterflies) {
    //    butterfly.controller.update(delta);  // butterfly.controller is missing in clones
    //}

    // debugUpdate(delta);

}

function debugUpdate(delta) {
    switch (stage) {
        case -1:
            // ### DEBUG time only; normally all start from hover (fly) animation
            layout.trinkets.forEach((trinket) => {
                // assign to animation groups
                // AnimationManager::addToGroup(group, set, obj)
                if (trinket.userData.idx % 2 == 0) {
                    // even
                    if (trinket.userData.overTable) {
                        // addToGroup(animGroupIdle2, idleTrinkets2, trinket)
                        moveToAnimationGroup(trinket, animGroupIdle2);
                    }
                    else {
                        // addToGroup(animGroupFly2, flyTrinkets2, trinket)
                        moveToAnimationGroup(trinket, animGroupFly2);
                    }
                }
                else {
                    // odd
                    if (trinket.userData.overTable) {
                        // addToGroup(animGroupIdle1, idleTrinkets1, trinket)
                        moveToAnimationGroup(trinket, animGroupIdle1);
                    }
                    else {
                        // addToGroup(animGroupFly1, flyTrinkets1, trinket)
                        moveToAnimationGroup(trinket, animGroupFly1);
                    }
                }
            });

            switchAnimation(animMgrIdle1, 'idle', 0);   // turn animation for the group once. Then just move trinkets between the groups.
            switchAnimation(animMgrIdle2, 'idle', 0);
            switchAnimation(animMgrFly1, 'hover', 0);
            switchAnimation(animMgrFly2, 'hover', 0);
            stage++;
            break;
        case 0:
            break;
    }
}

function setGrass() {
    console.log(scenario + ': setGrass()');

    // grass-block-6x8
    grass.scale.set(2 * GRASS_SCALE, 1, GRASS_SCALE);
    grass.position.z = -2;

    scene.add(grass);
}

function setTable() {
    console.log(scenario + ': setTable()');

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

// ### use my TrinketLayout class
//let layout;
function setButterflies() {
    console.log(scenario + ': setButterflies()');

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
    switch (event.keyCode) {
        case 32:	// space
            let vis = layout.debugQuads.banner.visible;
            layout.setVisualize(!vis); // toggle
            break;
        case 39:    // ->
            stage++;
            break;
    }
}
function __onDocumentKeyDown(event) {
    let name = '';

    // debugger;
    // 39: ->

    switch (event.keyCode) {
        case 32:	// space
            let vis = layout.debugQuads.banner.visible;
            layout.setVisualize(!vis); // toggle
            break;
        case 49:	// 1
            name = 'idle';
            break;

        case 50:	// 2
            name = 'hover';
            break;
    }

    if (name) {
        if (name == 'idle') {
            //switch all to idle
            //// AnimationManager::moveAll(fromGroup, fromSet, toGroup, toSet)
            //moveAll(animGroupFly1, flyTrinkets1, animGroupIdle1, idleTrinkets1);
            //moveAll(animGroupFly2, flyTrinkets2, animGroupIdle2, idleTrinkets2);

            layout.trinkets.forEach((trinket) => {
                if (trinket.userData.animationGroup == animGroupFly1)
                    moveToAnimationGroup(trinket, animGroupIdle1)
                else if (trinket.userData.animationGroup == animGroupFly2)
                    moveToAnimationGroup(trinket, animGroupIdle1)
            });
        }
        else {
            //switch all to fly
            //moveAll(animGroupIdle1, idleTrinkets1, animGroupFly1, flyTrinkets1);
            //moveAll(animGroupIdle2, idleTrinkets2, animGroupFly2, flyTrinkets2);
            layout.trinkets.forEach((trinket) => {
                if (trinket.userData.animationGroup == animGroupIdle1)
                    moveToAnimationGroup(trinket, animGroupFly1)
                else if (trinket.userData.animationGroup == animGroupIdle2)
                    moveToAnimationGroup(trinket, animGroupFly2)
            });
        }
    }

}

/**
 * 
 * huge issues again with movement of trinkets between animation groups (AG)
 * my functions or functions suggested by DeepSeek - crash after couple of movements between AGs.
 * My approach: keep AG tracer in the trinket itself: t.userData.animationGroup
 * t.userData.animationGroup:
 * - undefined: never was in any AG
 * - null: removed from AG
 * - AG0: remove from AG0, add to 'group'
 * group:
 * - valid: add to group
 * - null: remove from current group, set current group property to null
 */

function moveToAnimationGroup(trinket, group) {
    // remove from current group
    if (trinket.userData.animationGroup) {
        // if already there
        if (trinket.userData.animationGroup == group) {
            console.log(`WARNING: Trinket: ${trinket.name} UUID: ${trinket.uuid} already included in the group ${group.name}`);
            return;
        }
        group.remove(trinket);    // if uncache() only, trinket keeps its animation! remove()
        //group.uncache(trinket);
    }

    if (group) {
        // ### DEBUG: same UUID errors
        // if (group._objects.find(({ name }) => name === trinket.name)) 
        if (group._objects.find(({ uuid }) => uuid === trinket.uuid))
            console.log(`ERROR: AG: ${group.name} trinket: ${trinket.name} UUID: ${trinket.uuid} already exists in the group!`);
        group.add(trinket);
    }

    trinket.userData.animationGroup = group;    // valid AG or null
}
//#endregion TEST

// Annoying rasing condition. Calling some function when some objects are not ready yet.
// Attempt to handle:
// objs[] - objects to wait for (!null)
// func - function to call when ready.
function waitAndCall(objs, func, maxAttempts = 20, interval = 100) {
    let attempts = 0;

    const timer = setInterval(() => {
        attempts++;

        // check objects
        let condition = true;
        for (let i = 0; i < objs.length; i++) {
            if (!objs[i]) {
                condition = false;
                break;
            }
        }

        if (condition) {
            clearInterval(timer);
            func();
        } else if (attempts >= maxAttempts) {
            clearInterval(timer);
            console.error('Assets failed to load after', maxAttempts, 'attempts');
        }
    }, interval);
}
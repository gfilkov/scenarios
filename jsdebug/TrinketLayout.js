// ---------------------------------------------------------------------------
// Kept as-is — public raster iterator
// ---------------------------------------------------------------------------
function forEachRasterPoint(raster, callback) {
    for (let i = 0; i < raster.Characters.length; i++) {
        const coords = raster.Characters[i].Coordinates;
        for (let j = 0; j < coords.length; j++) {
            const pnt = coords[j];
            callback({ X: pnt.X, Y: pnt.Y, iChar: i, iPoint: j, iLine: pnt.LineIndex });
        }
    }
}

// ---------------------------------------------------------------------------
// TrinketLayout — owns layout math, trinket clones, debug quads, and transform
// ---------------------------------------------------------------------------
class TrinketLayout {
    /**
     * @param {Object}   opts
     * @param {Object}   opts.raster            TextToCoords API result
     * @param {{w:number,h:number}} opts.rectBanner  centered at origin, XZ plane
     * @param {THREE.Object3D} opts.model       source model to clone
     * @param {number}   opts.trinketD          enclosing cylinder diameter (unscaled)
     * @param {number}   opts.trinketSizeMin    min scaled diameter
     * @param {number}   opts.trinketSizeMax    max scaled diameter
     * @param {number}   [opts.density=1]       raster-step fill factor
     * @param {boolean}  [opts.invertY=false]   flip raster Y when mapping to Z
     * @param {boolean}  [opts.withUserData=true] attach raster indices to userData
     * @param {boolean}  [opts.visualize=false] build debug quads
     * @param {Object}   [opts.debugColors]     { banner, enclosed, actual }
     * @param {number}   [opts.debugOpacity=0.25]
     * @param {function(THREE.Object3D, Object, TrinketLayout):void} [opts.onTrinket]
     */
    constructor({
        raster,
        rectBanner,
        model,
        trinketD,
        trinketSizeMin,
        trinketSizeMax,
        density = 1,
        invertY = false,
        withUserData = true,
        visualize = false,
        debugColors = { banner: 0xffff00, enclosed: 0xff0000, actual: 0x0000ff },
        debugOpacity = 0.25,
        onTrinket = null, 
    }) {
        if (!raster || !raster.Characters) throw new Error('TrinketLayout: invalid raster');
        if (!model) throw new Error('TrinketLayout: model is required');
        if (!(trinketD > 0)) throw new Error('TrinketLayout: trinketD must be > 0');
        if (!(rectBanner.w > 0 && rectBanner.h > 0)) throw new Error('TrinketLayout: invalid rectBanner');
        if (onTrinket !== null && typeof onTrinket !== 'function') {
            throw new Error('TrinketLayout: onTrinket must be a function or null');
        }

        Object.assign(this, {
            raster, rectBanner, model, trinketD,
            trinketSizeMin, trinketSizeMax,
            density, invertY, withUserData,
            visualize, debugColors, debugOpacity, onTrinket,
        });

        // outputs
        this.trinkets = [];
        this.rectEnclosed = null;
        this.rectActual = null;
        this.debugQuads = { banner: null, enclosed: null, actual: null };

        // derived (exposed for debugging)
        this.rasterSize = null;
        this.step = null;
        this.enclosedStep = null;
        this.enclosedScale = null;
        this.actualScale = null;

        // single transform handle — everything (trinkets + quads) lives under root
        this.root = new THREE.Group();
        this.root.name = 'TrinketLayout';

        // scratch vector, avoids per-call allocation in world-position reads
        this._worldVec = new THREE.Vector3();

        this.#computeLayout();
        this.#populate();
        if (this.visualize) this.#buildDebugQuads();
    }

    // ===========================================================================
    // Layout computation
    // ===========================================================================

    #computeLayout() {
        const rs = this.raster.Statistics.TextSize;
        this.rasterSize = { Width: rs.Width, Height: rs.Height };
        this.step = this.raster.Statistics.Step;

        const { Width: W, Height: H } = this.rasterSize;
        if (!(W > 0 && H > 0)) throw new Error('TrinketLayout: invalid rasterSize');

        // rectEnclosed: aspect H/W, centered at origin, inscribed in rectBanner
        const bw = this.rectBanner.w;
        const bh = this.rectBanner.h;
        let ew, eh;
        if (bw / bh > W / H) {
            eh = bh;            // height-limited
            ew = bh * (W / H);
        } else {
            ew = bw;            // width-limited
            eh = bw * (H / W);
        }
        this.rectEnclosed = { w: ew, h: eh };

        // scale pipeline
        this.enclosedStep = ew / W;
        this.enclosedScale = (this.enclosedStep * this.density) / this.trinketD;

        let actualScale = this.enclosedScale;
        const scaledD = this.trinketD * actualScale;
        if (scaledD > this.trinketSizeMax) {
            actualScale = this.trinketSizeMax / this.trinketD;
        } else if (scaledD < this.trinketSizeMin) {
            actualScale = this.trinketSizeMin / this.trinketD;
        }
        this.actualScale = actualScale;

        // rectActual: rectEnclosed scaled by actualScale/enclosedScale, same center
        const k = this.actualScale / this.enclosedScale;
        this.rectActual = { w: ew * k, h: eh * k };
    }

    // ===========================================================================
    // Population
    // ===========================================================================

    #populate() {
        const { Width: W, Height: H } = this.rasterSize;
        const { w: aw, h: ah } = this.rectActual;
        const scale = this.actualScale;
        const invertY = this.invertY;
        const withUserData = this.withUserData;
        const onTrinket = this.onTrinket;

        forEachRasterPoint(this.raster, ({ X, Y, iChar, iPoint, iLine }) => {
            const wx = (X / W) * aw;
            let wz = (Y / H) * ah;
            if (invertY) wz = -wz;

            //const trinket = this.model.clone();   // not for skinned meshes!
            //const trinket = THREE.SkeletonUtils.clone(this.model);
            const trinket = SkeletonUtils.clone(this.model);

            trinket.scale.setScalar(scale);
            trinket.position.set(wx, 0, wz);
            if (withUserData) trinket.userData.rasterIndex = { iChar, iPoint, iLine };

            if (onTrinket) {
                onTrinket(trinket, { X, Y, iChar, iPoint, iLine, wx, wz, scale }, this);
            }

            this.trinkets.push(trinket);
            this.root.add(trinket);
        });
    }

    // ===========================================================================
    // Debug visualization
    // ===========================================================================

    #buildDebugQuads() {
        const padY = this.step * 0.01;

        this.debugQuads.banner = this.#makeQuad(
            this.rectBanner.w, this.rectBanner.h,
            0, this.debugColors.banner, 'debug:banner'
        );

        this.debugQuads.enclosed = this.#makeQuad(
            this.rectEnclosed.w, this.rectEnclosed.h,
            padY, this.debugColors.enclosed, 'debug:enclosed'
        );

        if (this.rectActual.w !== this.rectEnclosed.w ||
            this.rectActual.h !== this.rectEnclosed.h) {
            this.debugQuads.actual = this.#makeQuad(
                this.rectActual.w, this.rectActual.h,
                padY * 2, this.debugColors.actual, 'debug:actual'
            );
        }
    }

    #makeQuad(w, h, yOffset, color, name) {
        const geo = new THREE.PlaneGeometry(w, h);
        const mat = new THREE.MeshBasicMaterial({
            color, opacity: this.debugOpacity, transparent: true,
            side: THREE.DoubleSide, depthWrite: false,
        });
        const quad = new THREE.Mesh(geo, mat);
        quad.name = name;
        quad.rotation.x = -Math.PI / 2;
        quad.position.set(0, yOffset, 0);
        this.root.add(quad);
        return quad;
    }

    /** Toggle debug visualization after construction. */
    setVisualize(on) {
        on = !!on;
        if (on && !this.debugQuads.banner) this.#buildDebugQuads();
        for (const q of Object.values(this.debugQuads)) {
            if (q) q.visible = on;
        }
        this.visualize = on;
        return this;
    }

    // ===========================================================================
    // Whole-enchilada transform
    // ===========================================================================

    setPosition(x, y, z) { this.root.position.set(x, y, z); return this; }
    setRotation(x, y, z) { this.root.rotation.set(x, y, z); return this; }

    setTransform({ position, rotation, scale } = {}) {
        if (position) this.root.position.set(position.x, position.y, position.z);
        if (rotation) this.root.rotation.set(rotation.x, rotation.y, rotation.z);
        if (scale) this.root.scale.set(scale.x, scale.y, scale.z);
        return this;
    }

    /** Add the whole enchilada (root group) to a parent Object3D. */
    addTo(parent) { parent.add(this.root); return this; }

    // ===========================================================================
    // World-space queries
    // ===========================================================================

    /** Ensure world matrices under root are current. */
    _updateWorld() {
        if (this.root.parent) this.root.parent.updateMatrixWorld(true);
        else this.root.updateMatrixWorld(true);
        return this;
    }

    /**
     * World position of a single trinket (by index or object).
     * Returns null if not found.
     */
    getTrinketWorldPosition(which, target = new THREE.Vector3()) {
        const t = typeof which === 'number' ? this.trinkets[which] : which;
        if (!t) return null;
        this._updateWorld();
        return t.getWorldPosition(target);
    }

    /**
     * World positions of all trinkets — fresh array of Vector3.
     * Safe against the "all entries alias one vector" footgun.
     */
    getAllWorldPositions() {
        this._updateWorld();
        const v = new THREE.Vector3();
        return this.trinkets.map((t) => t.getWorldPosition(v).clone());
    }

    /** World position of a named debug quad ('banner' | 'enclosed' | 'actual'). */
    getQuadWorldPosition(which, target = new THREE.Vector3()) {
        const q = this.debugQuads[which];
        if (!q) return null;
        this._updateWorld();
        return q.getWorldPosition(target);
    }

    // ===========================================================================
    // Cleanup
    // ===========================================================================

    dispose() {
        // trinkets
        for (const t of this.trinkets) {
            t.traverse((o) => {
                if (o.geometry && o.geometry !== this.model.geometry) o.geometry.dispose?.();
                if (o.material) {
                    const mats = Array.isArray(o.material) ? o.material : [o.material];
                    for (const m of mats) m.dispose?.();
                }
            });
        }
        this.trinkets.length = 0;

        // debug quads
        for (const q of Object.values(this.debugQuads)) {
            if (!q) continue;
            q.geometry.dispose();
            q.material.dispose();
            this.root.remove(q);
        }
        this.debugQuads = { banner: null, enclosed: null, actual: null };

        // detach from scene
        if (this.root.parent) this.root.parent.remove(this.root);
    }
}
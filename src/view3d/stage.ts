// Draws the scene when asked: shadows, then flat colour, then ink lines, then light.
import {
  AddEquation, BufferGeometry, CustomBlending, DepthTexture, Float32BufferAttribute, GLSL3, LessEqualCompare, LinearFilter, Material, Matrix4, Mesh, NearestFilter, OneMinusSrcAlphaFactor,
  type Object3D, OrthographicCamera, PlaneGeometry, RawShaderMaterial, Scene, SrcAlphaFactor, UnsignedInt248Type, UnsignedIntType, Vector3, Vector4, WebGLRenderer, WebGLRenderTarget, DepthStencilFormat, DepthFormat, DoubleSide,
} from 'three'
import { axes, type Look } from './camera'
import { GLOW_FRAG, GLOW_VERT, INK_FRAG, PART_FRAG, PART_VERT, QUAD_VERT, SHADOW_FRAG, SHADOW_VERT, TABLE_FRAG } from './shaders'

const FAR = 1000, SHADOW = 2048
/** Towards the sun, and the direction that makes a surface bright. x, up, towards the viewer. */
const SUN = new Vector3(-.58, .81, -.06).normalize(), TONE = new Vector3(-.44, .89, .12).normalize()
export const rgb = (hex: string) => new Vector3(...[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number])
const material = (o: ConstructorParameters<typeof RawShaderMaterial>[0]) => new RawShaderMaterial({ glslVersion: GLSL3, ...o })

export interface Paint extends RawShaderMaterial { uniforms: { uTint: { value: Vector4 }; uLit: { value: Vector4 }; uBurn: { value: number }; uId: { value: number } } & RawShaderMaterial['uniforms'] }
export interface Glow { at: Vector3; size: number; color: Vector3; amount: number }

export class Stage {
  readonly scene = new Scene()
  readonly renderer: WebGLRenderer
  private camera = new OrthographicCamera(-1, 1, 1, -1, 0, FAR)
  private lamp = new OrthographicCamera(-1, 1, 1, -1, 0, FAR)
  private target: WebGLRenderTarget
  private shadow: WebGLRenderTarget
  private quad: Mesh
  private quadScene = new Scene()
  private glowScene = new Scene()
  private glows: Mesh[] = []
  private table: Mesh
  private cast = material({ vertexShader: SHADOW_VERT, fragmentShader: SHADOW_FRAG, side: DoubleSide })
  private shared: Record<string, { value: unknown }>
  private w = 1; private h = 1; private ratio = 1
  /** Extra sharpness: 2 draws every pixel four times */
  fine = 2
  shadowsOld = true

  constructor(canvas: HTMLCanvasElement, background: string, ink: string) {
    this.renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, powerPreference: 'default' })
    this.renderer.autoClear = false; this.renderer.info.autoReset = false; this.renderer.setClearColor(0, 0)
    this.target = new WebGLRenderTarget(1, 1, { count: 2, minFilter: NearestFilter, magFilter: NearestFilter, depthTexture: new DepthTexture(1, 1, UnsignedInt248Type) })
    this.target.depthTexture!.format = DepthStencilFormat
    const depth = new DepthTexture(SHADOW, SHADOW, UnsignedIntType); depth.format = DepthFormat; depth.compareFunction = LessEqualCompare; depth.minFilter = depth.magFilter = LinearFilter
    this.shadow = new WebGLRenderTarget(SHADOW, SHADOW, { depthTexture: depth })
    this.shared = { uTone: { value: TONE }, uLook: { value: new Vector3() }, uShadow: { value: depth }, uShadowMatrix: { value: new Matrix4() } }
    const canvasColor = rgb(background), plane = new PlaneGeometry(4000, 4000)
    this.table = new Mesh(plane, material({ vertexShader: PART_VERT, fragmentShader: TABLE_FRAG, uniforms: { ...this.shared, uCanvas: { value: canvasColor } } }))
    plane.rotateX(-Math.PI / 2); plane.setAttribute('color', new Float32BufferAttribute(new Float32Array(16), 4)); this.table.frustumCulled = false; this.scene.add(this.table)
    const tri = new BufferGeometry(); tri.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
    this.quad = new Mesh(tri, material({ vertexShader: QUAD_VERT, fragmentShader: INK_FRAG, depthTest: false, depthWrite: false, uniforms: {
      uColor: { value: this.target.textures[0] }, uInfo: { value: this.target.textures[1] }, uDepth: { value: this.target.depthTexture }, uCanvas: { value: canvasColor }, uInk: { value: rgb(ink) }, uFar: { value: FAR }, uFine: { value: 2 },
    } }))
    this.quad.frustumCulled = false; this.quadScene.add(this.quad)
  }

  /** Every piece that can change by itself has its own paint. They all share one program. */
  paint(id: number): Paint {
    return material({ vertexShader: PART_VERT, fragmentShader: PART_FRAG, uniforms: { ...this.shared, uTint: { value: new Vector4(0, 0, 0, 0) }, uLit: { value: new Vector4(0, 0, 0, 0) }, uBurn: { value: 0 }, uId: { value: id } } }) as Paint
  }

  size(w: number, h: number, ratio: number) {
    if (w === this.w && h === this.h && ratio === this.ratio) return
    this.w = w; this.h = h; this.ratio = ratio; this.renderer.setPixelRatio(ratio); this.renderer.setSize(w, h, false)
  }

  /** The circuit's outer corners on the table, and its height, so the shadow picture fits it closely */
  private lampOver(box: { x0: number; y0: number; x1: number; y1: number; top: number }) {
    const mid = new Vector3((box.x0 + box.x1) / 2, 0, (box.y0 + box.y1) / 2), r = Math.hypot(box.x1 - box.x0, box.y1 - box.y0) / 2 + box.top + 2, c = this.lamp
    c.left = c.bottom = -r; c.right = c.top = r; c.position.copy(mid).addScaledVector(SUN, FAR / 2); c.up.set(0, 0, -1); c.lookAt(mid); c.updateProjectionMatrix(); c.updateMatrixWorld()
    ;(this.shared.uShadowMatrix.value as Matrix4).multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)
  }

  setGlows(list: Glow[]) {
    while (this.glows.length < list.length) {
      const m = new Mesh(new PlaneGeometry(1, 1), material({ vertexShader: GLOW_VERT, fragmentShader: GLOW_FRAG, transparent: true, depthTest: false, depthWrite: false, blending: CustomBlending, blendEquation: AddEquation, blendSrc: SrcAlphaFactor, blendDst: OneMinusSrcAlphaFactor,
        uniforms: { uAt: { value: new Vector3() }, uSize: { value: 1 }, uColor: { value: new Vector3() }, uAmount: { value: 0 }, uDepth: { value: this.target.depthTexture } } }))
      m.frustumCulled = false; this.glows.push(m); this.glowScene.add(m)
    }
    this.glows.forEach((m, i) => {
      const g = list[i], u = (m.material as RawShaderMaterial).uniforms; m.visible = !!g; if (!g) return
      u.uAt.value.copy(g.at); u.uSize.value = g.size; u.uColor.value.copy(g.color); u.uAmount.value = g.amount
    })
  }

  render(look: Look, box: { x0: number; y0: number; x1: number; y1: number; top: number }) {
    const { renderer: r, camera: c } = this, { into, up } = axes(look), pw = Math.round(this.w * this.ratio) * this.fine, ph = Math.round(this.h * this.ratio) * this.fine
    if (this.target.width !== pw || this.target.height !== ph) this.target.setSize(pw, ph)
    c.left = -this.w / 2 / look.k; c.right = -c.left; c.top = this.h / 2 / look.k; c.bottom = -c.top
    const ahead = new Vector3(into[0], into[2], into[1]); c.position.set(look.x, 0, look.y).addScaledVector(ahead, -FAR / 2)
    c.up.set(up[0], up[2], up[1]); c.lookAt(look.x, 0, look.y); c.updateProjectionMatrix(); c.updateMatrixWorld(); (this.shared.uLook.value as Vector3).copy(ahead)
    r.info.reset()
    if (this.shadowsOld) {
      this.lampOver(box); this.table.visible = false; this.scene.overrideMaterial = this.cast
      r.setRenderTarget(this.shadow); r.clear(); r.render(this.scene, this.lamp); this.scene.overrideMaterial = null; this.table.visible = true; this.shadowsOld = false
    }
    r.setRenderTarget(this.target); r.clear(); r.render(this.scene, c)
    r.setRenderTarget(null); (this.quad.material as RawShaderMaterial).uniforms.uFine.value = this.fine; r.render(this.quadScene, c)
    if (this.glows.some(g => g.visible)) r.render(this.glowScene, c)
  }

  /** Gives back everything the graphics card holds */
  dispose() {
    const free = (o: Object3D) => { if (o instanceof Mesh) { o.geometry.dispose(); for (const m of [o.material].flat() as Material[]) m.dispose() } }
    for (const s of [this.scene, this.quadScene, this.glowScene]) { s.traverse(free); s.clear() }
    this.cast.dispose(); this.target.depthTexture?.dispose(); this.target.dispose(); this.shadow.depthTexture?.dispose(); this.shadow.dispose(); this.renderer.dispose(); if (!this.renderer.getContext().isContextLost()) this.renderer.forceContextLoss()
  }
}

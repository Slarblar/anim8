import {
  Line,
  Mesh,
  Points,
  Scene,
  Vector3,
  type LineBasicMaterial,
  type MeshStandardMaterial,
  type PerspectiveCamera,
  type PlaneGeometry,
  type PointsMaterial,
} from 'three'
import {
  CSS3DObject,
  CSS3DRenderer,
} from 'three/examples/jsm/renderers/CSS3DRenderer.js'

// Use the original scene's card canvases and world matrices when WebGL is unavailable.
export class GlobeCssRenderer {
  private readonly css = new CSS3DRenderer()
  private readonly objects = new Scene()
  private readonly sky = document.createElement('canvas')
  private readonly stars = document.createElement('canvas')
  private readonly cards: {
    mesh: Mesh<PlaneGeometry, MeshStandardMaterial>
    face: CSS3DObject
    scale: Vector3
  }[] = []
  private readonly arcs: Line[] = []
  private readonly particles: Points[] = []
  private readonly normal = new Vector3()
  private readonly sightline = new Vector3()
  private readonly v = new Vector3()
  private width = 1
  private height = 1
  private starCameraZ: number | null = null

  constructor(private canvas: HTMLCanvasElement) {
    for (const el of [this.sky, this.css.domElement]) {
      Object.assign(el.style, {
        position: 'absolute',
        inset: '0',
        pointerEvents: 'none',
      })
      el.setAttribute('aria-hidden', 'true')
      canvas.after(el)
    }
    // DOM faces sit above the stars and curves. The original canvas still receives all input.
    this.sky.after(this.css.domElement)
  }

  compile(scene: Scene) {
    scene.traverse((obj) => {
      if (obj instanceof Points) this.particles.push(obj)
      else if (obj instanceof Line) this.arcs.push(obj)
      else if (obj instanceof Mesh && obj.userData.out) {
        const mesh = obj as Mesh<PlaneGeometry, MeshStandardMaterial>
        const image = mesh.material.map?.image
        if (!(image instanceof HTMLCanvasElement)) return
        const face = new CSS3DObject(image)
        Object.assign(image.style, {
          width: image.width + 'px',
          height: image.height + 'px',
          maxWidth: 'none',
          maxHeight: 'none',
          backfaceVisibility: 'hidden',
          pointerEvents: 'none',
          filter: 'brightness(.86)',
        })
        face.matrixAutoUpdate = false
        const { width, height } = mesh.geometry.parameters
        this.cards.push({
          mesh,
          face,
          scale: new Vector3(width / image.width, height / image.height, 1),
        })
        this.objects.add(face)
      }
    })
  }

  setSize(w: number, h: number) {
    this.width = w
    this.height = h
    this.css.setSize(w, h)
    for (const el of [this.sky, this.stars]) {
      const ratio = Math.min(window.devicePixelRatio || 1, 2)
      el.width = Math.round(w * ratio)
      el.height = Math.round(h * ratio)
      el.style.width = w + 'px'
      el.style.height = h + 'px'
      el.getContext('2d')?.setTransform(ratio, 0, 0, ratio, 0, 0)
    }
    this.starCameraZ = null
  }

  private paintStars(camera: PerspectiveCamera) {
    const ctx = this.stars.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, this.width, this.height)
    for (const group of this.particles) {
      const points = group.geometry.getAttribute('position')
      const material = group.material as PointsMaterial
      ctx.fillStyle = 'rgba(239,241,255,' + material.opacity + ')'
      for (let i = 0; i < points.count; i++) {
        this.v
          .fromBufferAttribute(points, i)
          .applyMatrix4(group.matrixWorld)
          .project(camera)
        if (this.v.z < -1 || this.v.z > 1) continue
        const x = ((this.v.x + 1) * this.width) / 2,
          y = ((1 - this.v.y) * this.height) / 2
        ctx.fillRect(x, y, material.size * 0.7, material.size * 0.7)
      }
    }
    this.starCameraZ = camera.position.z
  }

  render(scene: Scene, camera: PerspectiveCamera) {
    scene.updateMatrixWorld()
    camera.updateMatrixWorld()
    for (const { mesh, face, scale } of this.cards) {
      mesh.getWorldDirection(this.normal)
      this.sightline
        .setFromMatrixPosition(mesh.matrixWorld)
        .negate()
        .add(camera.position)
      face.visible = this.normal.dot(this.sightline) > 0
      if (!face.visible) continue
      face.matrix.copy(mesh.matrixWorld).scale(scale)
      face.matrixWorldNeedsUpdate = true
      face.element.style.opacity = String(mesh.material.opacity)
    }
    this.css.render(this.objects, camera)
    const ctx = this.sky.getContext('2d')
    if (!ctx) return
    if (camera.position.z !== this.starCameraZ) this.paintStars(camera)
    ctx.clearRect(0, 0, this.width, this.height)
    ctx.drawImage(this.stars, 0, 0, this.width, this.height)
    const coreRadius = Math.max(1, Math.min(this.width, this.height) * 0.051)
    const halo = ctx.createRadialGradient(
      this.width / 2,
      this.height / 2,
      0,
      this.width / 2,
      this.height / 2,
      coreRadius
    )
    halo.addColorStop(0, 'rgba(130,143,172,.055)')
    halo.addColorStop(0.85, 'rgba(130,143,172,.035)')
    halo.addColorStop(1, 'rgba(130,143,172,0)')
    ctx.fillStyle = halo
    ctx.fillRect(
      this.width / 2 - coreRadius,
      this.height / 2 - coreRadius,
      coreRadius * 2,
      coreRadius * 2
    )
    for (const arc of this.arcs) {
      const points = arc.geometry.getAttribute('position')
      const material = arc.material as LineBasicMaterial
      ctx.beginPath()
      for (let i = 0; i < points.count; i++) {
        this.v
          .fromBufferAttribute(points, i)
          .applyMatrix4(arc.matrixWorld)
          .project(camera)
        const x = ((this.v.x + 1) * this.width) / 2,
          y = ((1 - this.v.y) * this.height) / 2
        if (!i) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.strokeStyle = 'rgba(152,162,204,' + material.opacity + ')'
      ctx.stroke()
    }
  }

  dispose() {
    this.css.domElement.remove()
    this.sky.remove()
    this.objects.clear()
  }
}

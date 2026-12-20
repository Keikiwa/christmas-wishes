import * as THREE from 'three';

/**
 * 高通透光学立体玻璃球壳模块
 * 中心保持极高澄澈度（不发雾、不遮糊圣诞树与照片），
 * 轮廓边缘呈现柔和清晰的 Fresnel 玻璃折射亮边与左上/右上双弧形环境反光。
 */
export class GlobeShell {
  constructor({ config }) {
    this._config = config;
    this.group = null;
    this.radius = 2.08;
    this.centerY = 0.35;
    this._geometries = [];
    this._materials = [];
  }

  build() {
    const group = new THREE.Group();
    group.name = 'GlobeShellGroup';
    group.position.set(0, this.centerY, 0);

    const segments = this._config.qualityTier === 'low' ? 44 : 68;
    const rings = this._config.qualityTier === 'low' ? 32 : 52;

    // 1. 极高透光物理清漆外球（仅保留极微弱镜面环境反光，绝不发雾）
    const outerGeo = new THREE.SphereGeometry(this.radius, segments, rings);
    const outerMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#ffffff'),
      transparent: true,
      opacity: 0.055,
      roughness: 0.03,
      metalness: 0.02,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      reflectivity: 1.0,
      ior: 1.5,
      envMapIntensity: 1.45,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    const outerMesh = new THREE.Mesh(outerGeo, outerMat);
    outerMesh.name = 'GlassSphereOuter';
    outerMesh.renderOrder = 20;
    group.add(outerMesh);

    // 2. 光学 Fresnel 边缘高光 + 弧形暖光窗影着色器层
    const rimGeo = new THREE.SphereGeometry(this.radius + 0.008, segments, rings);
    const rimMat = new THREE.ShaderMaterial({
      uniforms: {
        uRimColor: { value: new THREE.Color(this._config.theme?.accentGoldLight || '#f5e4be') },
        uGlowColor: { value: new THREE.Color('#ffffff') },
      },
      vertexShader: /* glsl */ `
        varying vec3 vNormalWorld;
        varying vec3 vViewDir;
        varying vec3 vLocalPos;
        void main() {
          vLocalPos = normalize(position);
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vNormalWorld = normalize(mat3(modelMatrix) * normal);
          vViewDir = normalize(cameraPosition - worldPos.xyz);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uRimColor;
        uniform vec3 uGlowColor;
        varying vec3 vNormalWorld;
        varying vec3 vViewDir;
        varying vec3 vLocalPos;
        void main() {
          vec3 N = normalize(vNormalWorld);
          vec3 V = normalize(vViewDir);
          float ndotv = clamp(dot(N, V), 0.0, 1.0);

          // 极锐利干净的光学玻璃外缘亮边，中心彻底澄澈不发灰发雾
          float rimSharp = pow(1.0 - ndotv, 6.5) * 0.62;
          float rimSoft = pow(1.0 - ndotv, 3.8) * 0.055;

          // 左上主窗弧形高光 + 右上冷月微反光（更具真实吹制玻璃质感）
          vec3 L1 = normalize(vec3(-0.56, 0.76, 0.52));
          vec3 H1 = normalize(L1 + V);
          float spec1 = pow(max(dot(N, H1), 0.0), 88.0) * 0.52;

          vec3 L2 = normalize(vec3(0.66, 0.56, 0.44));
          vec3 H2 = normalize(L2 + V);
          float spec2 = pow(max(dot(N, H2), 0.0), 120.0) * 0.28;

          // 把窗框的倒影限制在侧缘两段弧线上，保持中央挂件可读。
          vec3 eyeNormal = mat3(viewMatrix) * N;
          float arc = exp(-pow(abs(ndotv-.39)*25.,2.));
          float crescent = arc * smoothstep(.79,.99,dot(normalize(eyeNormal.xy + .0001),vec2(-.8,.6)));
          float glint = exp(-pow(abs(ndotv-.23)*58.,2.))
                      * smoothstep(.83,.99,dot(normalize(eyeNormal.xy + .0001),vec2(.96,-.28)));
          float alpha = clamp(rimSharp + rimSoft + spec1 + spec2 + crescent*.36 + glint*.51, 0.0, 0.88);
          vec3 coolGlass = vec3(0.92, 0.96, 1.0);
          vec3 col = mix(uRimColor, coolGlass, clamp(pow(1.0 - ndotv, 5.0) * 0.72 + spec2, 0.0, 1.0));
          col = mix(col, uGlowColor, clamp(spec1 * 1.4, 0.0, 1.0));
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
    });
    const rimMesh = new THREE.Mesh(rimGeo, rimMat);
    rimMesh.name = 'GlassSphereFresnelRim';
    rimMesh.renderOrder = 21;
    group.add(rimMesh);

    this._geometries.push(outerGeo, rimGeo);
    this._materials.push(outerMat, rimMat);
    this.group = group;
    this._rimMat = rimMat;
    return group;
  }

  updateTheme(theme) {
    if (this._rimMat && theme?.accentGoldLight) {
      this._rimMat.uniforms.uRimColor.value.set(theme.accentGoldLight);
    }
  }

  dispose() {
    this._geometries.forEach((g) => g.dispose());
    this._materials.forEach((m) => m.dispose());
    this._geometries = [];
    this._materials = [];
  }
}

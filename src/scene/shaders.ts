export const emberVertexShader = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalDir;
  varying vec3 vLocalPos;
  varying vec3 vViewDir;

  void main() {
    vUv = uv;
    vLocalPos = position;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vNormalDir = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - worldPos.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

export const emberFragmentShader = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform float uIntensity;
  uniform float uHoldBoost;
  uniform float uExtinguished;

  varying vec2 vUv;
  varying vec3 vNormalDir;
  varying vec3 vLocalPos;
  varying vec3 vViewDir;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float value = 0.0;
    float amp = 0.5;
    for (int i = 0; i < 4; i++) {
      value += amp * noise(p);
      p = p * 2.07 + vec2(17.1, 9.2);
      amp *= 0.5;
    }
    return value;
  }

  void main() {
    vec2 p = vLocalPos.xz * 13.0 + vec2(vLocalPos.y * 6.0, -uTime * 0.14);
    float n1 = fbm(p);
    float n2 = fbm(p * 1.9 + vec2(uTime * 0.35, -uTime * 0.22));
    float cracks = smoothstep(0.28, 0.78, n1 * 0.65 + n2 * 0.55);

    // Organic breathing pulse plus subtle crackle when holding to extinguish
    float breathe = 0.78 + 0.22 * sin(uTime * 1.45 + n1 * 3.0);
    float crackle = 0.90 + 0.14 * sin(uTime * 14.0 + n2 * 9.0) * uHoldBoost;
    float heightMask = smoothstep(-0.04, 0.14, vLocalPos.y);
    float heat = clamp(cracks * (0.48 + heightMask * 0.62) * breathe * crackle, 0.0, 1.0);
    heat = clamp(heat * (uIntensity + uHoldBoost * 0.72), 0.0, 1.35);

    // Blackbody ember ramp
    vec3 charAsh   = vec3(0.11, 0.10, 0.095);
    vec3 coldAsh   = vec3(0.24, 0.23, 0.22);
    vec3 deepRed   = vec3(0.47, 0.09, 0.035);
    vec3 emberGlow = vec3(0.92, 0.36, 0.16);
    vec3 goldCore  = vec3(1.00, 0.76, 0.45);

    vec3 hotCol = mix(charAsh, deepRed, smoothstep(0.10, 0.38, heat));
    hotCol = mix(hotCol, emberGlow, smoothstep(0.32, 0.68, heat));
    hotCol = mix(hotCol, goldCore, smoothstep(0.64, 1.05, heat));

    // Gentle fresnel glow around tip silhouette
    float ndv = clamp(dot(normalize(vNormalDir), normalize(vViewDir)), 0.0, 1.0);
    float rim = pow(1.0 - ndv, 2.2) * 0.35 * (1.0 - uExtinguished);
    hotCol += emberGlow * rim * breathe * (0.5 + uHoldBoost * 0.8);

    // Smooth cooling to dead ash
    vec3 deadCol = mix(charAsh, coldAsh, n1 * 0.85);
    vec3 finalCol = mix(hotCol, deadCol, clamp(uExtinguished, 0.0, 1.0));

    gl_FragColor = vec4(finalCol, 1.0);
  }
`;

export const smokeVertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uWindX;
  uniform float uSeed;

  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec3 pos = position;
    float h = uv.y;
    float curl = sin(h * 4.2 - uTime * 1.15 + uSeed) * 0.14 * h;
    float micro = cos(h * 9.0 - uTime * 1.9 + uSeed * 2.1) * 0.045 * h;
    float drift = uWindX * pow(h, 1.35) * 0.92;
    pos.x += curl + micro + drift;
    pos.z += sin(h * 3.1 - uTime * 0.85 + uSeed * 1.7) * 0.09 * h;

    // Gentle widening as smoke rises and diffuses
    pos.x *= mix(0.28, 1.55, pow(h, 0.82));

    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

export const smokeFragmentShader = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform float uSmokeAlpha;
  uniform float uWindX;
  uniform float uEmberWarmth;
  uniform float uSeed;
  uniform float uLightTheme;

  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 5; i++) {
      v += a * noise(p);
      p = rot * p * 2.04 + vec2(3.1, 7.4);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    float h = vUv.y;
    float t = uTime * 0.34;

    // Advecting wispy plume coordinates
    vec2 uv = vec2(vUv.x - 0.5, h);
    uv.x += sin(h * 5.2 - t * 2.4 + uSeed) * 0.08 * smoothstep(0.0, 0.4, h);
    uv.x -= uWindX * h * 0.12;

    float warpX = fbm(vec2(uv.x * 2.5 + uSeed, h * 2.6 - t * 1.45));
    float warpY = fbm(vec2(uv.x * 2.8 + 4.3, h * 3.1 - t * 1.1 + uSeed));
    vec2 advected = vec2(uv.x * (2.6 - h * 0.85) + (warpX - 0.5) * 0.72, h * 3.0 - t * 1.85 + (warpY - 0.5) * 0.35);
    float wisp = fbm(advected + vec2(uSeed * 1.3, 0.0));

    // Secondary crisp curl filament near the base
    float centerDist = abs(uv.x + (warpX - 0.5) * (0.08 + h * 0.24));
    float width = mix(0.065, 0.44, pow(h, 0.88));
    float radialFade = 1.0 - smoothstep(width * 0.18, width, centerDist);

    // Guarantee zero visible plane border edges on all 4 sides
    float edgeX = smoothstep(0.0, 0.18, vUv.x) * (1.0 - smoothstep(0.82, 1.0, vUv.x));
    float fadeBottom = smoothstep(0.0, 0.08, h);
    float fadeTop = 1.0 - smoothstep(0.32, 0.98, h);

    float density = smoothstep(0.28, 0.80, wisp * 0.92 + (1.0 - h) * 0.18);
    float alpha = density * radialFade * edgeX * fadeBottom * fadeTop * uSmokeAlpha;
    alpha *= mix(0.68, 0.30, h);
    alpha *= mix(1.0, 0.62, uLightTheme);

    // Dark: silver mist + warm ember bounce; Light: delicate ink-wash sepia smoke
    vec3 coolMistDark = vec3(0.81, 0.79, 0.76);
    vec3 coolMistLight = vec3(0.34, 0.31, 0.28);
    vec3 warmBounceDark = vec3(0.95, 0.56, 0.31);
    vec3 warmBounceLight = vec3(0.68, 0.31, 0.17);
    vec3 coolMist = mix(coolMistDark, coolMistLight, uLightTheme);
    vec3 warmBounce = mix(warmBounceDark, warmBounceLight, uLightTheme);
    float warmMask = (1.0 - smoothstep(0.0, 0.22, h)) * uEmberWarmth;
    vec3 smokeCol = mix(coolMist, warmBounce, warmMask * 0.48);

    gl_FragColor = vec4(smokeCol, clamp(alpha, 0.0, 0.58));
  }
`;

export const particleVertexShader = /* glsl */ `
  attribute float aScale;
  attribute float aSpeed;
  attribute float aPhase;
  attribute float aKind;

  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uHoldBoost;
  uniform float uBurst;
  uniform float uExtinguished;
  uniform float uWindX;

  varying float vKind;
  varying float vAlpha;

  void main() {
    vKind = aKind;
    float cycle = fract(aPhase + uTime * aSpeed * (1.0 + uHoldBoost * 0.55));
    vec3 pos = position;

    // Gentle upward drift for ash motes; sharper float/flare for ember sparks
    float rise = mix(2.2, 1.35 + uBurst * 1.4, aKind);
    pos.y += cycle * rise;
    pos.x += sin(uTime * (0.9 + aSpeed * 2.0) + aPhase * 12.0) * (0.14 + cycle * 0.22);
    pos.x += uWindX * cycle * 0.65;
    pos.z += cos(uTime * 0.8 + aPhase * 9.0) * (0.10 + cycle * 0.14);

    if (aKind > 0.5) {
      float spread = 1.0 + uBurst * 2.4;
      pos.x *= spread;
      pos.z *= spread;
    }

    float fadeIn = smoothstep(0.0, 0.12, cycle);
    float fadeOut = 1.0 - smoothstep(0.55, 1.0, cycle);
    float sparkBoost = mix(1.0, 0.85 + uHoldBoost * 0.9 + uBurst * 1.35, aKind);
    float liveMask = mix(1.0 - uExtinguished * 0.88, 1.0 - uExtinguished, aKind);
    vAlpha = fadeIn * fadeOut * sparkBoost * liveMask;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;
    float sizeFactor = aScale * (1.0 + uHoldBoost * 0.25 * aKind);
    gl_PointSize = clamp((sizeFactor * uPixelRatio * 48.0) / max(-mvPos.z, 0.5), 1.5, 22.0);
  }
`;

export const particleFragmentShader = /* glsl */ `
  precision highp float;

  uniform float uLightTheme;

  varying float vKind;
  varying float vAlpha;

  void main() {
    float dist = length(gl_PointCoord - vec2(0.5));
    if (dist > 0.5) discard;
    float soft = pow(1.0 - dist * 2.0, 2.0);

    vec3 ashColorDark = vec3(0.76, 0.73, 0.69);
    vec3 ashColorLight = vec3(0.32, 0.29, 0.26);
    vec3 sparkColorDark = vec3(1.0, 0.58, 0.24);
    vec3 sparkColorLight = vec3(0.84, 0.30, 0.10);
    vec3 ashColor = mix(ashColorDark, ashColorLight, uLightTheme);
    vec3 sparkColor = mix(sparkColorDark, sparkColorLight, uLightTheme);
    vec3 col = mix(ashColor, sparkColor, step(0.5, vKind));
    float baseAlpha = mix(0.28, 0.88, step(0.5, vKind));
    baseAlpha *= mix(1.0, 0.65, uLightTheme);

    gl_FragColor = vec4(col, soft * vAlpha * baseAlpha);
  }
`;

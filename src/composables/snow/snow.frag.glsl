#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform vec2 uResolution;
uniform float uTime;
uniform float uDark;

// Параметры фонового шума (как в исходном шейдере).
const float noiseIntensity = 2.8;
const float noiseDefinition = 0.6;
const vec2 glowPos = vec2(-2.0, 0.0);

// Наклон падения снега и общий сдвиг поля влево.
const float windSkew = 0.35;
const float snowDriftX = 0.06;

const vec3 darkBackgroundColor = vec3(0.01, 0.16, 0.32);
const vec3 darkSnowColor = vec3(0.86, 0.94, 1.0);
const vec3 lightSnowColor = vec3(0.22, 0.38, 0.65);

// Dave Hoskins hash без sin — заметно дешевле для GPU, чем fract(sin(dot(...))).
float random(vec2 co) {
  vec3 p = fract(vec3(co.xyx) * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float noise(in vec2 p) {
  p *= noiseIntensity;
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(random(i + vec2(0.0, 0.0)), random(i + vec2(1.0, 0.0)), u.x),
    mix(random(i + vec2(0.0, 1.0)), random(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(in vec2 uv) {
  uv *= 5.0;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  float f = 0.5000 * noise(uv); uv = m * uv;
  f += 0.2500 * noise(uv); uv = m * uv;
  f += 0.1250 * noise(uv); uv = m * uv;
  f += 0.0625 * noise(uv); uv = m * uv;

  f = 0.5 + 0.5 * f;
  return f;
}

// Общая форма облаков/ветра для тёмной и светлой темы:
// одни и те же пятна и одно и то же движение.
float backgroundField(vec2 uv) {
  float velocity = uTime / 1.6;
  float intensity = sin(uv.x * 3.0 + velocity * 2.0) * 1.1 + 1.5;
  uv.y -= 2.0;
  vec2 bp = uv + glowPos;
  uv *= noiseDefinition;

  // ripple
  float rb = fbm(vec2(uv.x * 0.5 - velocity * 0.03, uv.y)) * 0.1;
  uv += rb;

  // coloring
  float rz = fbm(uv * 0.9 + vec2(velocity * 0.35, 0.0));
  rz *= dot(bp * intensity, bp) + 1.2;
  return rz;
}

// Тёмная версия фона из исходного шейдера.
vec3 darkBackground(vec2 uv) {
  float rz = backgroundField(uv);
  vec3 col = darkBackgroundColor / (0.1 - rz);
  return sqrt(abs(col));
}

// Светлая версия: маска формы — ровно тот же синий канал и тот же vignette,
// что видит тёмная тема. Меняется только палитра, поэтому контуры совпадают.
vec3 lightBackground(vec2 uv) {
  float rz = backgroundField(uv);
  vec3 darkShape = sqrt(abs(darkBackgroundColor / (0.1 - rz)));

  float vignette = clamp(2.0 - abs(uv.y * 2.0), 0.0, 1.0);
  float blue = clamp(darkShape.b * vignette, 0.0, 1.0);

  // Тот же синий канал, но растянутый на весь диапазон: контуры те же,
  // зато движение ветра не сливается со светлым небом.
  float cloud = clamp((blue - 0.08) / 0.47, 0.0, 1.0);

  vec3 sky = vec3(0.54, 0.74, 0.96);
  return mix(sky, vec3(0.97, 0.99, 1.0), cloud);
}

void main() {
  vec2 q = gl_FragCoord.xy / uResolution.xy * 2.0 - 1.0;
  q.x *= uResolution.x / uResolution.y;

  float vignette = 2.0 - abs(q.y * 2.0);
  vec3 color = uDark > 0.5
    ? darkBackground(q) * vignette
    : lightBackground(q);

  vec3 snowColor = mix(lightSnowColor, darkSnowColor, uDark);

  // snow — точки из исходного сниппета
  float snow = 0.0;
  vec2 frag = gl_FragCoord.xy / uResolution.x;

  // Эти величины не зависят от k/i — считаем один раз на пиксель,
  // а не 66 раз внутри циклов.
  float rotation = sin(uTime * 2.5) * 0.7;
  float rotation2 = cos(uTime * 2.5) * 0.7;

  for (int k = 0; k < 6; k++) {
    float fk = float(k);
    float timeFall = uTime + float(k * 1352);
    float timeSway = (uTime + float(k * 6185)) * 0.6;

    // поэтому начинаем с 1 — визуально результат тот же.
    for (int i = 1; i < 12; i++) {
      float fi = float(i);
      float cellSize = 2.0 + fi * 3.0;
      float fall = 0.3 * timeFall * (1.0 / fi);
      float sway = 0.01 * sin(timeSway + fi) * (5.0 / fi);
      vec2 uv = frag + vec2(sway + fall * windSkew + snowDriftX, fall);
      vec2 uvStep = ceil(uv * cellSize - vec2(0.5, 0.5)) / cellSize;

      float x = random(uvStep + vec2(0.0, fk * 12.0)) - 0.5;
      float y = random(uvStep + vec2(37.0, fk * 57.0)) - 0.5;

      float randomMagnitude1 = rotation / cellSize;
      float randomMagnitude2 = rotation2 / cellSize;

      float d = 5.0 * distance(
        uvStep + vec2(x * y, y) * randomMagnitude1 + vec2(y, x) * randomMagnitude2,
        uv
      );

      float omiVal = random(uvStep + vec2(89.0, fk * 17.0));
      if (omiVal < 0.08) {
        float newd = (x + 1.0) * 0.4 * clamp(1.9 - d * (15.0 + x * 6.3) * (cellSize / 1.4), 0.0, 1.0);
        snow += newd;
      }
    }
  }

  if (uDark > 0.5) {
    color += snowColor * snow;
  } else {
    color = mix(color, snowColor, clamp(snow, 0.0, 1.0) * 0.85);
  }

  gl_FragColor = vec4(color, 1.0);
}

// Draws small 3D cars on top of a camera picture, with WebGL.
//
// Positions are in squares on the board, like in geometry.js, with the height
// as third number. A "view" is the 3 x 4 matrix from tracker.js.

import { colourOf } from "./palette.js";

// ------------------------------------------------------------------ shapes

// Every corner has a position, a direction for the light, a colour, and how
// much of the car's own paint covers that colour.
const GLASS = [0.1, 0.15, 0.2, 0];
const TYRE = [0.07, 0.08, 0.09, 0];
const PAINT = [1, 1, 1, 1];
const WHITE = [1, 1, 1, 0];
const PUPIL = [0.05, 0.07, 0.1, 0];
const LAMP = [1, 0.93, 0.65, 0];
const TAIL = [0.75, 0.08, 0.08, 0];
const GROUND = [0.2, 0.22, 0.25, 0];

function shape() {
  const data = [];
  const corner = (p, n, c) => data.push(...p, ...n, ...c);
  return {
    data,
    /** A box with round edges, from its middle. radius = half the size is a ball. */
    box([x, y, z], [w, d, h], radius, colour, detail = 3) {
      const half = [w / 2, d / 2, h / 2];
      const r = Math.min(radius, ...half);
      const inner = half.map((v) => v - r);
      // Each side: round, flat, round. [tilt, end] pairs, the flat part lies
      // between the two pairs with tilt 0.
      const steps = [-1, 1].flatMap((end) => Array.from({ length: detail + 1 }, (_, i) =>
        [(end < 0 ? i / detail - 1 : i / detail), end]));
      for (let axis = 0; axis < 3; axis++) {
        const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
        for (const side of [-1, 1]) {
          const point = ([ti, ei], [tj, ej]) => {
            const n = [0, 0, 0];
            n[axis] = side;
            n[u] = Math.tan((ti * Math.PI) / 4);
            n[v] = Math.tan((tj * Math.PI) / 4);
            const size = Math.hypot(...n);
            const normal = n.map((k) => k / size);
            const place = [0, 0, 0];
            place[axis] = side * inner[axis];
            place[u] = ei * inner[u];
            place[v] = ej * inner[v];
            return [place.map((p, k) => p + normal[k] * r + [x, y, z][k]), normal];
          };
          for (let i = 0; i + 1 < steps.length; i++) {
            for (let j = 0; j + 1 < steps.length; j++) {
              const [a, b, c, e] = [point(steps[i], steps[j]), point(steps[i + 1], steps[j]),
                point(steps[i + 1], steps[j + 1]), point(steps[i], steps[j + 1])];
              for (const [p, normal] of [a, b, c, a, c, e]) corner(p, normal, colour);
            }
          }
        }
      }
      return this;
    },
    /** A wheel standing up, its axle along y. */
    wheel([x, y, z], radius, width) {
      const steps = 14;
      for (let i = 0; i < steps; i++) {
        const [a, b] = [i, i + 1].map((k) => (k / steps) * Math.PI * 2);
        const at = (t, side, r = radius) => [x + Math.cos(t) * r, y + (side * width) / 2, z + Math.sin(t) * r];
        const out = (t) => [Math.cos(t), 0, Math.sin(t)];
        for (const [t, s] of [[a, -1], [b, -1], [b, 1], [a, -1], [b, 1], [a, 1]]) corner(at(t, s), out(t), TYRE);
        for (const s of [-1, 1]) {
          for (const p of [[x, y + (s * width) / 2, z], at(a, s), at(b, s)]) corner(p, [0, s, 0], TYRE);
          const cap = [0.72, 0.74, 0.76, 0];
          const near = (t) => [x + Math.cos(t) * radius * 0.5, y + s * (width / 2 + 0.004), z + Math.sin(t) * radius * 0.5];
          for (const p of [[x, y + s * (width / 2 + 0.004), z], near(a), near(b)]) corner(p, [0, s, 0], cap);
        }
      }
      return this;
    },
  };
}

// Cars point along +x, stand on height 0 and have their middle at (0, 0).
function carShape(len) {
  const s = shape();
  const long = len - 0.2;
  const front = long / 2;
  for (const x of [-front + 0.36, front - 0.36]) {
    for (const y of [-0.34, 0.34]) s.wheel([x, y, 0.13], 0.13, 0.12);
  }
  if (len === 3) {
    s.box([-0.36, 0, 0.42], [long - 0.72, 0.76, 0.62], 0.06, PAINT);
    s.box([front - 0.34, 0, 0.35], [0.66, 0.72, 0.48], 0.12, PAINT);
    s.box([front - 0.2, 0, 0.46], [0.36, 0.62, 0.2], 0.06, GLASS);
    s.box([-0.1, 0, 0.13], [long - 0.3, 0.6, 0.08], 0.03, TYRE, 2);
  } else {
    s.box([0, 0, 0.25], [long, 0.74, 0.26], 0.12, PAINT);
    s.box([-0.08, 0, 0.42], [0.96, 0.62, 0.28], 0.13, GLASS);
    s.box([-0.08, 0, 0.53], [0.66, 0.56, 0.08], 0.04, PAINT);
  }
  for (const y of [-0.24, 0.24]) {
    s.box([front - 0.01, y, 0.27], [0.05, 0.13, 0.09], 0.02, LAMP, 2);
    s.box([-front + 0.01, y, 0.27], [0.05, 0.13, 0.07], 0.02, TAIL, 2);
  }
  return s.data;
}

// Eyes on the roof, looking forward.
function eyesShape(len) {
  const s = shape();
  const x = len === 3 ? len / 2 - 0.4 : 0.12;
  const z = len === 3 ? 0.66 : 0.62;
  for (const y of [-0.17, 0.17]) {
    s.box([x, y, z], [0.27, 0.27, 0.27], 0.135, WHITE, 6);
    s.box([x + 0.085, y, z + 0.05], [0.14, 0.14, 0.14], 0.07, PUPIL, 5);
  }
  return s.data;
}

const boardShape = () => shape().box([3.12, 3, 0.09], [6.9, 6.6, 0.18], 0.09, GROUND, 6).data;
export const BOARD_HEIGHT = 0.18;

// ----------------------------------------------------------------- shaders

const HEAD = "precision highp float;\n";
const PROJECT = `
uniform vec4 view0, view1, view2;
vec4 onScreen(vec3 p) {
  vec4 q = vec4(p, 1.0);
  float u = dot(view0, q), v = dot(view1, q), w = dot(view2, q);
  // Parts of the picture (0 to 1, y down) to WebGL's -1 to 1, y up.
  return vec4(2.0 * u - w, w - 2.0 * v, (w * 61.0 - 120.0) / 59.0, w);
}`;

const PICTURE = {
  vertex: `${HEAD}attribute vec2 at; uniform vec2 part; varying vec2 uv;
    void main() { uv = 0.5 + vec2(at.x, -at.y) * 0.5 * part; gl_Position = vec4(at, 0.999, 1.0); }`,
  fragment: `${HEAD}uniform sampler2D picture; varying vec2 uv;
    void main() { gl_FragColor = texture2D(picture, uv); }`,
};

const SOLID = {
  vertex: `${HEAD}attribute vec3 at; attribute vec3 normal; attribute vec4 colour;
    uniform vec4 place; uniform vec2 heading; uniform float size; ${PROJECT}
    varying vec3 n; varying vec4 c; varying float h;
    vec2 turned(vec2 v) { return vec2(v.x * heading.x - v.y * heading.y, v.x * heading.y + v.y * heading.x); }
    void main() {
      vec3 p = at * size;
      n = vec3(turned(normal.xy), normal.z); c = colour; h = at.z;
      gl_Position = onScreen(vec3(turned(p.xy), p.z) + place.xyz);
    }`,
  fragment: `${HEAD}uniform vec3 paint; uniform float alpha, glow;
    varying vec3 n; varying vec4 c; varying float h;
    void main() {
      vec3 base = mix(c.rgb, paint, c.a);
      vec3 u = normalize(n);
      float sun = max(dot(u, normalize(vec3(-0.45, -0.35, 0.85))), 0.0);
      float shine = pow(max(dot(u, normalize(vec3(-0.2, -0.05, 1.0))), 0.0), 40.0);
      vec3 lit = base * (0.5 + 0.2 * u.z + 0.45 * sun) + shine * 0.16;
      lit = mix(lit, vec3(1.0, 0.85, 0.3), glow * 0.35);
      gl_FragColor = vec4(lit * alpha, alpha);
    }`,
};

// Flat drawings on the board: soft shadows, and the painted lines.
const FLAT = {
  vertex: `${HEAD}attribute vec2 at; uniform vec4 area; uniform float height; ${PROJECT}
    varying vec2 p;
    void main() { p = mix(area.xy, area.zw, at * 0.5 + 0.5); gl_Position = onScreen(vec3(p, height)); }`,
  fragment: `${HEAD}uniform float kind, alpha, soft; uniform vec4 area; uniform vec2 half_; varying vec2 p;
    float line(float d, float w) { return 1.0 - smoothstep(w, w + 0.02, abs(d)); }
    void main() {
      if (kind < 0.5) {
        vec2 d = abs(p - (area.xy + area.zw) * 0.5) - half_;
        float out_ = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
        float a = alpha * (1.0 - smoothstep(-soft, soft, out_));
        gl_FragColor = vec4(0.0, 0.0, 0.0, a);
      } else if (kind > 2.5) {
        // A glowing frame around the squares of a real car.
        vec2 d = abs(p - (area.xy + area.zw) * 0.5) - half_ + 0.16;
        float off = abs(length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - 0.16);
        float a = max(1.0 - smoothstep(0.03, 0.06, off), 0.5 * exp(-off * 9.0)) * alpha;
        gl_FragColor = vec4(1.0, 0.81, 0.14, 1.0) * a;
      } else if (kind > 1.5) {
        // The guide on a bare table: yellow lines on see-through blue.
        vec2 end = area.zw - 0.15;
        float inside = step(-0.05, p.x) * step(p.x, end.x) * step(-0.05, p.y) * step(p.y, end.y);
        vec2 q = abs(fract(p + 0.5) - 0.5);
        float lines = 1.0 - smoothstep(0.03, 0.055, min(q.x, q.y));
        gl_FragColor = mix(vec4(0.05, 0.16, 0.45, 0.45), vec4(1.0, 0.81, 0.14, 1.0), lines) * inside * alpha;
      } else {
        float inside = step(-0.03, p.x) * step(p.x, 6.03) * step(-0.03, p.y) * step(p.y, 6.03);
        vec2 q = abs(fract(p + 0.5) - 0.5);
        float white = inside * (1.0 - smoothstep(0.015, 0.035, min(q.x, q.y))) * 0.55;
        // Three yellow arrows at the exit, in the third row.
        float arrows = 0.0;
        for (int i = 0; i < 2; i++) {
          float x = p.x - 6.17 - float(i) * 0.15 + abs(p.y - 2.5) * 0.7;
          arrows = max(arrows, line(x - 0.1, 0.025) * step(abs(p.y - 2.5), 0.2));
        }
        vec4 paint = vec4(vec3(white), white);
        gl_FragColor = mix(paint, vec4(1.0, 0.81, 0.14, 1.0), arrows) * alpha;
      }
    }`,
};

function program(gl, { vertex, fragment }) {
  const made = gl.createProgram();
  for (const [type, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(made, shader);
  }
  gl.linkProgram(made);
  if (!gl.getProgramParameter(made, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(made));
  const names = new Map();
  return {
    use: () => gl.useProgram(made),
    input: (name) => gl.getAttribLocation(made, name),
    set: (name) => {
      if (!names.has(name)) names.set(name, gl.getUniformLocation(made, name));
      return names.get(name);
    },
  };
}

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

/** Where a point is in the picture, as parts of it, and how far away. */
export function project(view, [x, y, z]) {
  const row = (i) => view[i] * x + view[i + 1] * y + view[i + 2] * z + view[i + 3];
  const w = row(8);
  return [row(0) / w, row(4) / w, w];
}

const PICTURES = 4; // two on their way, one on the screen, one spare

// ------------------------------------------------------------------- scene

/** Throws when WebGL is not available. */
export function createScene(canvas) {
  const gl = canvas.getContext("webgl", { antialias: true, alpha: false });
  if (!gl) throw new Error("no WebGL");
  const [picture, solid, flat] = [PICTURE, SOLID, FLAT].map((source) => program(gl, source));

  const buffer = (numbers) => {
    const made = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, made);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(numbers), gl.STATIC_DRAW);
    return { made, count: numbers.length };
  };
  const square = buffer([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]);
  const models = {
    car2: buffer(carShape(2)), car3: buffer(carShape(3)),
    eyes2: buffer(eyesShape(2)), eyes3: buffer(eyesShape(3)),
    board: buffer(boardShape()),
  };

  const textures = Array.from({ length: PICTURES }, () => {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    for (const name of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, name, gl.CLAMP_TO_EDGE);
    for (const name of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, name, gl.LINEAR);
    return { texture, part: [1, 1] };
  });
  let turn = 0;

  function resize() {
    const sharp = Math.min(2, window.devicePixelRatio || 1);
    const width = Math.round(canvas.clientWidth * sharp);
    const height = Math.round(canvas.clientHeight * sharp);
    if (width && (canvas.width !== width || canvas.height !== height)) {
      canvas.width = width;
      canvas.height = height;
    }
  }

  function setView(shader, view) {
    gl.uniform4fv(shader.set("view0"), view.slice(0, 4));
    gl.uniform4fv(shader.set("view1"), view.slice(4, 8));
    gl.uniform4fv(shader.set("view2"), view.slice(8, 12));
  }

  function drawSolid(model, { x, y, z = 0, angle = 0, size = 1, paint = [1, 1, 1], alpha = 1, glow = 0 }) {
    const { made, count } = models[model];
    gl.bindBuffer(gl.ARRAY_BUFFER, made);
    for (const [name, items, offset] of [["at", 3, 0], ["normal", 3, 12], ["colour", 4, 24]]) {
      const input = solid.input(name);
      gl.enableVertexAttribArray(input);
      gl.vertexAttribPointer(input, items, gl.FLOAT, false, 40, offset);
    }
    gl.uniform4f(solid.set("place"), x, y, z, 0);
    gl.uniform2f(solid.set("heading"), Math.cos(angle), Math.sin(angle));
    gl.uniform1f(solid.set("size"), size);
    gl.uniform3fv(solid.set("paint"), paint);
    gl.uniform1f(solid.set("alpha"), alpha);
    gl.uniform1f(solid.set("glow"), glow);
    if (alpha < 1) {
      // First only the depth, so the inside doesn't show through the outside.
      gl.colorMask(false, false, false, false);
      gl.drawArrays(gl.TRIANGLES, 0, count / 10);
      gl.colorMask(true, true, true, true);
    }
    gl.drawArrays(gl.TRIANGLES, 0, count / 10);
  }

  function drawFlat({ kind, area, height, alpha, half = [0, 0], soft = 0.1 }) {
    gl.bindBuffer(gl.ARRAY_BUFFER, square.made);
    const input = flat.input("at");
    gl.enableVertexAttribArray(input);
    gl.vertexAttribPointer(input, 2, gl.FLOAT, false, 0, 0);
    gl.uniform1f(flat.set("kind"), kind);
    gl.uniform4fv(flat.set("area"), area);
    gl.uniform1f(flat.set("height"), height);
    gl.uniform1f(flat.set("alpha"), alpha);
    gl.uniform2fv(flat.set("half_"), half);
    gl.uniform1f(flat.set("soft"), soft);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  const middle = (car) => ({
    x: car.col + (car.horizontal ? car.len / 2 : 0.5),
    y: car.row + (car.horizontal ? 0.5 : car.len / 2),
    angle: car.horizontal ? 0 : -Math.PI / 2,
  });

  function shadow(car, floor, lift, alpha) {
    const { x, y } = middle(car);
    const half = [car.horizontal ? car.len / 2 - 0.16 : 0.32, car.horizontal ? 0.32 : car.len / 2 - 0.16];
    const soft = 0.1 + lift * 0.35;
    const [dx, dy] = [0.06 + lift * 0.4, 0.05 + lift * 0.3]; // away from the light
    const reach = half.map((v) => v + soft);
    drawFlat({
      kind: 0, height: floor + 0.006, half, soft, alpha,
      area: [x + dx - reach[0], y + dy - reach[1], x + dx + reach[0], y + dy + reach[1]],
    });
  }

  return {
    /** Keeps the current camera picture. Returns a number to pass to draw(). */
    keep(video, shape) {
      const [w, h] = [video.videoWidth, video.videoHeight];
      turn = (turn + 1) % PICTURES;
      const slot = textures[turn];
      gl.bindTexture(gl.TEXTURE_2D, slot.texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, video);
      const cut = Math.min(w, h / shape);
      slot.part = [cut / w, (cut * shape) / h];
      return turn;
    },

    /**
     * Draws a kept picture and, when `view` is not null, things on it:
     *   board   0 to 1, how far the board has popped up, or null for none
     *   lines   0 to 1, how clearly a bare grid of rows x cols lies there
     *   frames  [{ car, alpha }] glowing frames on the squares of real cars
     *   cars    [{ id, len, row, col, horizontal, lift, alpha, glow, eyes }]
     */
    draw(kept, view, { board = null, lines = 0, frames = [], cars = [], rows = 6, cols = 6 } = {}) {
      resize();
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 1);
      gl.depthMask(true);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.BLEND);
      gl.disable(gl.DEPTH_TEST);

      picture.use();
      gl.bindTexture(gl.TEXTURE_2D, textures[kept].texture);
      gl.uniform2fv(picture.set("part"), textures[kept].part);
      gl.bindBuffer(gl.ARRAY_BUFFER, square.made);
      const input = picture.input("at");
      gl.enableVertexAttribArray(input);
      gl.vertexAttribPointer(input, 2, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      if (!view) return;

      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

      if (lines > 0) {
        flat.use();
        setView(flat, view);
        gl.depthMask(false);
        drawFlat({ kind: 2, area: [-0.2, -0.2, cols + 0.2, rows + 0.2], height: 0.002, alpha: lines });
        gl.depthMask(true);
      }

      if (frames.length > 0) {
        flat.use();
        setView(flat, view);
        gl.depthMask(false);
        for (const { car, alpha } of frames) {
          const [wide, tall] = car.horizontal ? [car.len, 1] : [1, car.len];
          drawFlat({
            kind: 3, height: 0.004, alpha, half: [wide / 2 - 0.02, tall / 2 - 0.02],
            area: [car.col - 0.3, car.row - 0.3, car.col + wide + 0.3, car.row + tall + 0.3],
          });
        }
        gl.depthMask(true);
      }

      const floor = board === null ? 0 : BOARD_HEIGHT;
      if (board !== null) {
        flat.use();
        setView(flat, view);
        gl.depthMask(false);
        drawFlat({ kind: 0, area: [-1.1, -1.1, 7.6, 7.6], height: 0.003, half: [3.55, 3.45], soft: 0.35, alpha: 0.4 * board });
        gl.depthMask(true);
        solid.use();
        setView(solid, view);
        drawSolid("board", { x: 3 * (1 - board), y: 3 * (1 - board), size: Math.max(0.001, board) });
        if (board === 1) {
          flat.use();
          gl.depthMask(false);
          drawFlat({ kind: 1, area: [-0.2, -0.2, 6.55, 6.2], height: BOARD_HEIGHT + 0.004, alpha: 0.9 });
          gl.depthMask(true);
        }
      }

      // Shadows first, then the cars, see-through ones last.
      flat.use();
      setView(flat, view);
      gl.depthMask(false);
      for (const car of cars) shadow(car, onBoard(car) ? floor : 0, car.lift ?? 0, 0.42 * (car.alpha ?? 1));
      gl.depthMask(true);
      solid.use();
      setView(solid, view);
      for (const car of [...cars].sort((a, b) => (b.alpha ?? 1) - (a.alpha ?? 1))) {
        const place = {
          ...middle(car), z: (car.drop ?? (onBoard(car) ? floor : 0)) + (car.lift ?? 0),
          alpha: car.alpha ?? 1, glow: car.glow ?? 0, paint: rgb(colourOf(car.id)),
        };
        drawSolid(`car${car.len}`, place);
        if (car.eyes) drawSolid(`eyes${car.len}`, { ...place, glow: 0 });
      }
    },
  };
}

// The red car leaves the board on its right side and drives on the table.
const onBoard = (car) => !(car.horizontal && car.col > 5.6);

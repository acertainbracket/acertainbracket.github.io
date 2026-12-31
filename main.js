const nodeMode = ["localhost", "127.0.0.1"].includes(window.location.hostname) && !window.navigator.onLine;
let ComputeEngine;
let LATEX_DICTIONARY;
let LatexSyntax;
let MathfieldElement;
let mathVirtualKeyboard;

const importModules = ([
  {
    ComputeEngine: ce,
    LatexSyntax: ls,
    LATEX_DICTIONARY,
  },
  {default: p},
  {MathfieldElement: me, initVirtualKeyboardInCurrentBrowsingContext: initKeyboard}
]) => {
  const mvk = initKeyboard();
  const ld = LATEX_DICTIONARY;
  onModuleLoad(ce, ld, ls, p, me, mvk);
};

if (nodeMode) {
  Promise.all([
    import("./node_modules/@cortex-js/compute-engine/dist/compute-engine.esm.js"),
    import("./node_modules/p5/lib/p5.esm.js"),
    import("./node_modules/mathlive/mathlive.min.mjs"),
  ]).then(importModules)
} else {
  Promise.all([
    import("https://unpkg.com/@cortex-js/compute-engine@0.55.6?module"),
    import("https://cdn.jsdelivr.net/npm/p5@2.2.3/lib/p5.esm.js"),
    import("https://unpkg.com/mathlive@0.108.3?module"),
]).then(importModules);
}

const MATRIX_TYPES = [2, 3, 4].map(n => [2, 3, 4].map(m => `mat${n}x${m}`)).flat();
const PRIMITIVE_ADDABLE_TYPES = [...MATRIX_TYPES, "float", "vec2", "vec3", "vec4"];
const PRIMITIVE_MULTIPLICABLE_TYPE_TRIPLES = [
  ["float", "float", "float"],
  ...[2, 3, 4].map(n => [`float`, `vec${n}`, `vec${n}`]),
  ...[2, 3, 4].map(n => [2, 3, 4].map(m => [`float`, `mat${n}x${m}`, `mat${n}x${m}`])).flat(),
  ...[2, 3, 4].map(n => [`mat${n}`, `vec${n}`, `vec${n}`]),
  ...[2, 3, 4].map(n => [2, 3, 4].map(k => [2, 3, 4].map(m => [`mat${n}x${k}`, `mat${k}x${m}`, `mat${n}x${m}`])).flat()).flat(),
];

const EQUATION_INLINE_SHORTCUTS = {
  "log": "\\log",
  "re": "\\operatorname{Re}",
  "im": "\\operatorname{Im}",
  "arcsinh": "\\operatorname{arcsinh}",
  "arccot": "\\operatorname{arccot}",
};

const SIGNATURE_INLINE_SHORTCUTS = {
  "*": "\\times",
  "c": "\\C",
  "C": "\\C",
  "r": "\\R",
  "R": "\\R",
  "b": "\\mathbb{B}",
  "B": "\\mathbb{B}",
};

const parseSubscript = node => {
  if (Array.isArray(node)) {
    return "start_" + node.map(parseSubscript).join("_") + "_end";
  }
  if (node === "','") {
    return "comma";
  }
  return node;
}

const fix = s => ({insert: s, label: s,  shift: s.toUpperCase()})
const operations = [
  [
    {latex: "=", shift: "\\neq"}, 
    {latex: "<", shift: "\\leq"},
    {latex: ">", shift: "\\geq"},
    {latex: "\\sin", shift: "\\sin^{-1}"},
    {latex: "\\cos", shift: "\\cos^{-1}"},
    {latex: "\\tan", shift: "\\tan^{-1}"},
    {latex: "\\max", shift: "\\min"},
    {latex: "\\log"},
    {
      insert: "\\begin{bmatrix}#?\\\\#?\\end{bmatrix}",
      latex: "\\scriptscriptstyle{\\begin{bmatrix}x \\\\ y\\end{bmatrix}}"
    },
    {
      insert: "\\begin{bmatrix}#?\\\\#?\\\\#?\\end{bmatrix}",
      class: "hide-shift small",
      latex: "\\scriptscriptstyle{\\begin{bmatrix}x \\\\ y \\\\ z \\end{bmatrix}}",
      shift: {
        insert: "\\begin{bmatrix}#?\\\\#?\\\\#?\\\\#?\\end{bmatrix}",
        class: "small",
        latex: "\\scriptscriptstyle{\\begin{bmatrix}x\\\\y\\\\z\\\\w\\end{bmatrix}}",
      }
    },
  ],
  [
    {latex: "+"},
    {latex: "-"},
    { latex: "\\cdot"},
    {
      latex: "\\scriptscriptstyle{\\frac{#?}{#?}}",
      insert: "\\frac{#?}{#?}"
    },
    {latex: "#@^{#?}"},
    {latex: "\\sqrt{#?}"}, 
    {latex: "\\left(#0 \\right)"},
    {latex: "\\left[#0\\right]"},
    {latex: "|#?|", shift: "\\Vert#?\\Vert"},
    {latex: "\\left\\lfloor#0\\right\\rfloor", shift: "\\left\\lceil#0\\right\\rceil"},
  ],
].map(row => row.map(key => ({class: "hide-shift", ...key})));
const commands = ["[shift]", "[left]", "[right]", "[backspace]", "[undo]", "[redo]"];
const signatureLayout = {
  rows: [
    ["\\R^{2 \\times 2}", "\\R^{2\\times 3}", "\\R^{2 \\times 4}"],
    ["\\R^{3 \\times 2}", "\\R^{3\\times 3}", "\\R^{3 \\times 4}"],
    ["\\R^{4 \\times 2}", "\\R^{4\\times 3}", "\\R^{4 \\times 4}"],
    ["\\R", "\\R^2", "\\R^3", "\\R^4"],
    ["\\C", "\\mathbb{B}", "\\times"],
    commands,
  ]
};
const romanLayout = withOperations => ({
  label: "abc",
  rows: [
    ...(withOperations ? operations : []),
    "1234567890".split(""),
    "qwertyuiop".split("").map(fix),
    "asdfghjkl".split("").map(fix).concat(["#@_{#?}"]),
    "zxcvbnm".split("").map(fix).concat([",", "."]),
    commands,
  ]
});
const greekLayout = withOperations => ({
  label: "αβγ",
  rows: [
    ...(withOperations ? operations : []),
    "1234567890".split(""),
    "αβγδεζηθικ".split("").map(fix),
    "λμνξοπρστ".split("").map(fix).concat(["#@_{#?}"]),
    "υφχψω".split("").map(fix).concat([",", ".",]),
    commands,
  ]
});
let glslLoopID = 0;

async function onModuleLoad(ce, ld, ls, p, me, mvk) {
  ComputeEngine = ce;
  MathfieldElement = me;
  mathVirtualKeyboard = mvk;
  LATEX_DICTIONARY = ld.flat();
  LatexSyntax = ls;

  const url  = new URL(window.location.href);
  const example = url.searchParams.get("example");
  if (example) {
    await loadExample(example);
  }
  const data = url.searchParams.get("data");
  if (data) {
    loadEquationsFromObject(JSON.parse(base64Decode(data)));
  }

  document.querySelectorAll(".settings math-field:not([readonly])").forEach(element => {
    element.onfocus = () => {
      mathVirtualKeyboard.layouts = [romanLayout(true), greekLayout(true)];
    }
  });

  document.querySelector("#equation").onfocus = () => {
    mathVirtualKeyboard.layouts = [romanLayout(true), greekLayout(true)];
  };

  new p(sketch);
}

const fixPad = (s, n) => {
  const padLength = l => {
    let i = 0;
    while (i < l.length) {
      if (l.charAt(i) != " ") {
        return i;
      }
      i++;
    }
    return 0;
  }

  const lines = s.split("\n").splice(1);
  return lines.map(l => l.substring(padLength(lines[0]))).join("\n")
}

let canvasWidth = 750;
let canvasHeight = 750;
let canvasFrameRate = 60;

const reverseMapping = mapping => Object.fromEntries(
  Object.entries(mapping).map(([a,b]) => [b,a])
);

const topLevelMap = {
  "settings": "a",
  "functions": "b",
  "constants": "c",
}

const configSelectorsMap = {
  "#min-value": {
    shortName: "a",
    initial: 0,
  },
  "#max-value": {
    shortName: "b",
    initial: 1,
  },
  "#min-x": {
    shortName: "c",
    initial: 0,
  },
  "#max-x": {
    shortName: "d",
    initial: 1,
  },
  "#min-y": {
    shortName: "e",
    initial: 0,
  },
  "#max-y": {
    shortName: "f",
    initial: 1,
  },
  "#unit-t": {
    shortName: "g",
    initial: 1,
  },
  "#equation": {
    shortName: "h",
    initial: "xy",
  },
  "#colour-mode": {
    shortName: "i",
    initial: "greyscale",
  },
  "#canvas-width-input": {
    shortName: "j",
    initial: "300",
  },
  "#canvas-height-input": {
    shortName: "k",
    initial: "300",
  },
  "#canvas-frame-rate-input": {
    shortName: "l",
    initial: "20",
  },
  "#animation-mode": {
    shortName: "m",
    initial: "video",
  },
  "#canvas-rendering-time-input": {
    shortName: "n",
    initial: "5",
  },
};
const configSelectors = Object.keys(configSelectorsMap);

const functionSelectorsMap = {
  ".user-function-symbol": "a",
  ".user-function-input-signature": "b",
  ".user-function-output-signature": "c",
  ".user-function-inputs": "d",
  ".user-function-equation": "e",
  ".readonly-user-function-symbol": "f",
};
const functionSelectorsReverseMap = reverseMapping(functionSelectorsMap);
const functionSelectors = Object.keys(functionSelectorsMap);

const constantSelectorsMap = {
  ".user-constant-symbol": "a",
  ".user-constant-value": "b",
};
const constantSelectorsReverseMap = reverseMapping(constantSelectorsMap);
const constantSelectors = Object.keys(constantSelectorsMap);

const brightnessEquationElement = document.querySelector("#equation");

let compIterations = {};
let sumIterations = {};
let prodIterations = {};
let symbolsMap = {};
let symbolLineMap = new Map();
let mainOutputGLSLSignature = "float";
let mainInputGLSLSignature = "float x, float y, float t";
let mainInputGLSLVariables = "x, y, t";
let canvasAnimationMode = "video";

let t0;
let s;
let numRenderedFrames;

let animate;

let sketch = p5 => {
  p5.setup = () => {
    const canvas = p5.createCanvas(canvasWidth / p5.pixelDensity(), canvasHeight / p5.pixelDensity(), p5.WEBGL);
    canvas.elt.style.width = `${canvasWidth / window.devicePixelRatio}px`;
    canvas.elt.style.height = `${canvasHeight / window.devicePixelRatio}px`;
    p5.noStroke();
    p5.frameRate(canvasFrameRate);
    p5.background("white");
    p5.textAlign(p5.CENTER, p5.CENTER);
    p5.text("Loading...", p5.width / 2, p5.height / 2);
    p5.describe("An animation written with math.");

    const animateButton = p5.select("#animate-button");
    const canvasWidthInput = p5.select("#canvas-width-input");
    const canvasHeightInput = p5.select("#canvas-height-input");
    const canvasFrameRateInput = p5.select("#canvas-frame-rate-input");
    let vertSrc, fragSrc;

    animate = () => {
      try {
        p5.resizeCanvas(canvasWidth / p5.pixelDensity(), canvasHeight / p5.pixelDensity());
        canvas.elt.style.width = `${canvasWidth / window.devicePixelRatio}px`;
        canvas.elt.style.height = `${canvasHeight / window.devicePixelRatio}px`;
        [vertSrc, fragSrc] = generateGLSL();
        s = p5.createShader(vertSrc, fragSrc);
        p5.shader(s);
        canvasAnimationMode =
          document.querySelector("#animation-mode").value;
        const getValue = element => element.expression.evaluate({numericApproximation: true}).toString();
        s.setUniform("min_value",
          getValue(document.querySelector("#min-value")));
        s.setUniform("max_value",
          getValue(document.querySelector("#max-value")));
        s.setUniform("width", canvasWidth);
        s.setUniform("height", canvasHeight);
        s.setUniform("min_x",
          getValue(document.querySelector("#min-x")));
        s.setUniform("max_x",
          getValue(document.querySelector("#max-x")));
        s.setUniform("min_y",
          getValue(document.querySelector("#min-y")));
        s.setUniform("max_y",
          getValue(document.querySelector("#max-y")));
        s.setUniform("unit_t",
          getValue(document.querySelector("#unit-t")));
        if (canvasAnimationMode === "video") {
          p5.frameRate(canvasFrameRate);
          t0 = p5.millis();
        } else if (canvasAnimationMode === "image") {
          p5.background(0);
          numRenderedFrames = 0;
          p5.frameRate(20);
        }
        parseErrors(fragSrc, "");
      } catch (e) {
        console.error(e);
        parseErrors(fragSrc, e.toString());
        s = null;
      }
    };
    animateButton.mouseClicked(animate);
    animate();

    canvasWidthInput.changed(event => canvasWidth = window.parseInt(event.target.value));
    canvasHeightInput.changed(event => canvasHeight = window.parseInt(event.target.value));
    canvasFrameRateInput.changed(event => canvasFrameRate = window.parseInt(event.target.value));
  }

  p5.draw = () => {
    if (s) {
      try {
        if (canvasAnimationMode === "video") {
          s.setUniform("time", (p5.millis() - t0) / 1000)
          p5.plane(p5.width, p5.height);
        } else if (canvasAnimationMode === "image") {
          const renderingTime = document.querySelector("#canvas-rendering-time-input").value;
          const framesPerSecond = 20;
          const numberOfFrames = framesPerSecond * renderingTime
          const area = p5.width * p5.height;
          const side = Math.ceil(Math.sqrt(area / numberOfFrames));
          const rows = Math.ceil(p5.width / side);
          const columns = Math.ceil(p5.height / side);
          const row = numRenderedFrames % rows;
          const column = Math.floor(numRenderedFrames / rows);
          if (row <= rows && column <= columns) {
            p5.translate((row + 0.5) * side - p5.width / 2, (column + 0.5) * side - p5.height / 2);
            p5.plane(side, side);
            numRenderedFrames += 1;
          }
        }
      } catch (e) {
        s = null;
        console.error(e);
      }
    } else {
      p5.background("red");
    }
  }
}

const processLatex = latex => latex.replaceAll(/\bD\b/g, '\\mathrm{DSYMBOL}').replaceAll(/\bD_/g, '\\mathrm{DSYMBOL}_');
const processGlsl = glsl => glsl.replaceAll("DSYMBOL", "D");

const parseErrors = (fragSrc, errorString) => {
  const extraErrors = Array.from(errorString.matchAll(/:\d+/g)).map(match => match[0].substring(1));
  const lines = fragSrc.split("\n");

  console.log(lines.map((line, index) =>
    (index + 1).toString().padStart(3, " ") + " " + line
  ).join("\n"));

  let lineIndex = 0;
  let symbolIndex = 0;
  const symbols = Object.keys(symbolsMap).concat(["brightness"]);
  while (symbolIndex < symbols.length) {
    while (lineIndex < lines.length && !lines[lineIndex].includes(` ${symbols[symbolIndex]}(`)) {
      symbolLineMap.set(symbols[symbolIndex], lineIndex + 2);
      lineIndex++;
    }
    symbolIndex++;
  }

  document.querySelectorAll(".error").forEach(element => element.classList.remove("error"));

  const errorLines = lines
    .map((line, index) => [line, index + 1])
    .filter(([line, lineNumber]) => line.includes("ERROR"))
    .map(([line, lineNumber]) => lineNumber)
    .concat(extraErrors);

  for (let errorLine of Array.from(new Set(errorLines))) {
    let errorSymbol = null;
    for (let [symbol, symbolLine] of Array.from(symbolLineMap.entries()).toReversed()) {
      if (errorLine >= symbolLine) {
        errorSymbol = symbol;
        break;
      }
    }

    if (errorSymbol !== null) {
      if (errorSymbol === "brightness") {
        document.querySelector("#equation").classList.add("error");
      } else {
        symbolsMap[errorSymbol].nativeElement.classList.add("error");
      }
    }
  }
}

const operationDict = {
  "Log": (node, topLevelPrefixStrings, prefixStrings) => `my_log(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)})`,
  "Cos": (node, topLevelPrefixStrings, prefixStrings) => `cos(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)})`,
  "Arccos": (node, topLevelPrefixStrings, prefixStrings) => `acos(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)})`,
  "Sin": (node, topLevelPrefixStrings, prefixStrings) => `sin(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)})`,
  "Arcsin": (node, topLevelPrefixStrings, prefixStrings) => `asin(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)})`,
  "Tan": (node, topLevelPrefixStrings, prefixStrings) => `tan(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)})`,
  "Arctan": (node, topLevelPrefixStrings, prefixStrings) => `atan(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)})`,
  "Sec": (node, topLevelPrefixStrings, prefixStrings) => `sec(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)})`,
  "Arcsec": (node, topLevelPrefixStrings, prefixStrings) => `asec(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)})`,
  "Csc": (node, topLevelPrefixStrings, prefixStrings) => `csc(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)})`,
  "Arccsc": (node, topLevelPrefixStrings, prefixStrings) => `acsc(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)})`,
  "Cot": (node, topLevelPrefixStrings, prefixStrings) => `cot(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)})`,
  "Arccot": (node, topLevelPrefixStrings, prefixStrings) => `acot(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)})`,
  "Sinh": (node, topLevelPrefixStrings, prefixStrings) => `sinh(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)})`,
  "Arsinh": (node, topLevelPrefixStrings, prefixStrings) => `asinh(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)})`,
  "Cosh": (node, topLevelPrefixStrings, prefixStrings) => `cosh(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)})`,
  "Arcosh": (node, topLevelPrefixStrings, prefixStrings) => `acosh(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)})`,
  "Tanh": (node, topLevelPrefixStrings, prefixStrings) => `tanh(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)})`,
  "Artanh": (node, topLevelPrefixStrings, prefixStrings) => `atanh(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)})`,
  "Sqrt": (node, topLevelPrefixStrings, prefixStrings) => `sqrt(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)})`,
  "Floor": (node, topLevelPrefixStrings, prefixStrings) => `floor(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)})`,
  "Ceil": (node, topLevelPrefixStrings, prefixStrings) => `ceil(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)})`,
  "Abs": (node, topLevelPrefixStrings, prefixStrings) => `my_abs(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)})`,
  "Power": (node, topLevelPrefixStrings, prefixStrings) => {
    if (Object.hasOwn(symbolsMap, parseMjSymbol(node?.[1]))) {
      const functionSymbol = parseMjSymbol(node?.[1])
      if (!Object.hasOwn(compIterations, functionSymbol)) {
        compIterations[functionSymbol] = []
      }
      compIterations[functionSymbol].push({
        symbol: functionSymbol,
        amount: node[2],
        ...symbolsMap[functionSymbol]
      });
      return `${functionSymbol}_iterate_${parseConstantExpression(node[2])}`;
    }
    if (Number.isInteger(node[2]) && node[2] <= 4) {
      return `power_${node[2]}(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)})`;
    }
    return `power(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)}, ${mj2gl(node[2], topLevelPrefixStrings, prefixStrings)})`;
  },
  "Complex": (node, topLevelPrefixStrings, prefixStrings) => `complex(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)}, ${mj2gl(node[2], topLevelPrefixStrings, prefixStrings)})`,
  "Re": (node, topLevelPrefixStrings, prefixStrings) => `real_part(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)})`,
  "Im": (node, topLevelPrefixStrings, prefixStrings) => `imaginary_part(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)})`,
  "Add": (node, topLevelPrefixStrings, prefixStrings) => {
    if (prefixStrings === null) {
      return node.length === 3 ?
        `${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)} + ${mj2gl(node[2], topLevelPrefixStrings, prefixStrings)}` :
        `${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)} + (${mj2gl(["Add", ...node.slice(2)], topLevelPrefixStrings, prefixStrings)})`;
    }
    return node.length === 3 ?
      `add(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)}, ${mj2gl(node[2], topLevelPrefixStrings, prefixStrings)})` :
      `add(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)}, ${mj2gl(["Add", ...node.slice(2)], topLevelPrefixStrings, prefixStrings)})`;
  },
  "Subtract": (node, topLevelPrefixStrings, prefixStrings) => mj2gl(["Add", node[1], ["Negate", node[2]]], topLevelPrefixStrings, prefixStrings),
  "Negate": (node, topLevelPrefixStrings, prefixStrings) => prefixStrings === null ? `-1.0 * (${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)})` : `negate(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)})`,
  "Multiply": (node, topLevelPrefixStrings, prefixStrings) => {
    if (prefixStrings === null) {
      return node.length === 3 ?
        `${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)} * ${mj2gl(node[2], topLevelPrefixStrings, prefixStrings)}` :
        `${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)} * (${mj2gl(["Multiply", ...node.slice(2)], topLevelPrefixStrings, prefixStrings)})`;
    }
    return node.length === 3 ?
      `multiply(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)}, ${mj2gl(node[2], topLevelPrefixStrings, prefixStrings)})` :
      `multiply(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)}, ${mj2gl(["Multiply", ...node.slice(2)], topLevelPrefixStrings, prefixStrings)})`;
  },
  "Norm": (node, topLevelPrefixStrings, prefixStrings) => `length(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)})`,
  "Divide": (node, topLevelPrefixStrings, prefixStrings) => `divide(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)}, ${mj2gl(node[2], topLevelPrefixStrings, prefixStrings)})`,
  "Rational": (node, topLevelPrefixStrings, prefixStrings) => `(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)} / ${mj2gl(node[2], topLevelPrefixStrings, prefixStrings)})`,
  "Mod": (node, topLevelPrefixStrings, prefixStrings) => `mod(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)}, ${mj2gl(node[2], topLevelPrefixStrings, prefixStrings)})`,
  "Min": (node, topLevelPrefixStrings, prefixStrings) => node.length === 3 ?
  `min(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)}, ${mj2gl(node[2], topLevelPrefixStrings, prefixStrings)})` :
  `min(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)}, ${mj2gl(["Min", ...node.slice(2)], topLevelPrefixStrings, prefixStrings)})`,
  "Max": (node, topLevelPrefixStrings, prefixStrings) => node.length === 3 ?
  `max(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)}, ${mj2gl(node[2], topLevelPrefixStrings, prefixStrings)})` :
  `max(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)}, ${mj2gl(["Max", ...node.slice(2)], topLevelPrefixStrings, prefixStrings)})`,
  "CustomBoolean": (node, topLevelPrefixStrings, prefixStrings) => `float(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)})`,
  "List": (node, topLevelPrefixStrings, prefixStrings) => `float(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)})`,
  "Boole": (node, topLevelPrefixStrings, prefixStrings) => `float(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)})`,
  "Not": (node, topLevelPrefixStrings, prefixStrings) => node.length === 2 ?
  `!(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)})` : '(Error: expected single argument for not operator)',
  "And": (node, topLevelPrefixStrings, prefixStrings) => node.length === 3 ?
  `(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)} && ${mj2gl(node[2], topLevelPrefixStrings, prefixStrings)})` :
  `(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)} && ${mj2gl(["And", ...node.slice(2)], topLevelPrefixStrings, prefixStrings)})`,
  "Or": (node, topLevelPrefixStrings, prefixStrings) => node.length === 3 ?
  `(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)} || ${mj2gl(node[2], topLevelPrefixStrings, prefixStrings)})` :
  `(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)} || ${mj2gl(["Or", ...node.slice(2)], topLevelPrefixStrings, prefixStrings)})`,
  "Less": (node, topLevelPrefixStrings, prefixStrings) => `(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)} < ${mj2gl(node[2], topLevelPrefixStrings, prefixStrings)})`,
  "Greater": (node, topLevelPrefixStrings, prefixStrings) => `(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)} > ${mj2gl(node[2], topLevelPrefixStrings, prefixStrings)})`,
  "LessEqual": (node, topLevelPrefixStrings, prefixStrings) => `(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)} <= ${mj2gl(node[2], topLevelPrefixStrings, prefixStrings)})`,
  "GreaterEqual": (node, topLevelPrefixStrings, prefixStrings) => `(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)} >= ${mj2gl(node[2], topLevelPrefixStrings, prefixStrings)})`,
  "Equal": (node, topLevelPrefixStrings, prefixStrings) => `(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)} == ${mj2gl(node[2], topLevelPrefixStrings, prefixStrings)})`,
  "NotEqual": (node, topLevelPrefixStrings, prefixStrings) => `(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)} != ${mj2gl(node[2], topLevelPrefixStrings, prefixStrings)})`,
  "Matrix": (node, topLevelPrefixStrings, prefixStrings) => {
    const rows = node[1].length - 1;
    const columns = node[1][1].length - 1;
    if (columns === 1) {
      return `vec${rows}(${node[1].slice(1).map(entry => mj2gl(entry[1], topLevelPrefixStrings, prefixStrings))})`;
    }
    if (columns === rows && rows <= 4) {
      return `mat${rows}(${node[1].slice(1).map(list => list.slice(1).map(entry => mj2gl(entry, topLevelPrefixStrings, prefixStrings)))})`;
    }
  },
  "Transpose": (node, topLevelPrefixStrings, prefixStrings) => `transpose(${mj2gl(node[1])})`,
  "Subscript": (node, topLevelPrefixStrings, prefixStrings) => `${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)}_${parseSubscript(node[2])}`,
  "Apply": (node, topLevelPrefixStrings, prefixStrings) => `${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)}(${node.slice(2).map(otherNode => mj2gl(otherNode, topLevelPrefixStrings, prefixStrings)).join(",")})`,
  "Predicate": (node, topLevelPrefixStrings, prefixStrings) => mj2gl([node[1], ...node.slice(2)], topLevelPrefixStrings, prefixStrings),
  "InvisibleOperator": (node, topLevelPrefixStrings, prefixStrings) => {
    if (node.length > 3) {
      return mj2gl(["InvisibleOperator", node[1], ["InvisibleOperator", ...node.slice(2)]], topLevelPrefixStrings, prefixStrings);
    }
    if (
        node?.[1]?.[0] === "Power"
          && Object.hasOwn(symbolsMap, parseMjSymbol(node?.[1]?.[1]))
          && node?.[2]?.[0] === "Delimiter"
    ) {
      const functionSymbol = parseMjSymbol(node[1][1]);
      const amount = node[1][2];
      const mjInputs = Array.isArray(node[2][1]) ? node[2][1].slice(1) : [node[2][1]];

      if (!Object.hasOwn(compIterations, functionSymbol)) {
        compIterations[functionSymbol] = []
      }
      compIterations[functionSymbol].push({
        symbol: functionSymbol,
        amount,
        ...symbolsMap[functionSymbol]
      });
      let glInputs = mjInputs.map((child, index) =>
          symbolsMap[functionSymbol].inputSignature[index] === "complex" ?
            `injection_map(${mj2gl(child, topLevelPrefixStrings, prefixStrings)})` :
            mj2gl(child, topLevelPrefixStrings, prefixStrings))
      return `${functionSymbol}_iterate_${parseConstantExpression(amount)}(${glInputs.join(",")})`;
    } if (node?.[1]?.[0] === "Power" && node?.[1]?.[2]?.[0] === "InvisibleOperator" && node?.[1]?.[2]?.[1]?.[2]?.[1] === "'\\circ'") {
      return mj2gl(["Tuple", ["Power", node?.[1]?.[1], ['', '', node?.[1]?.[2]?.[2]]], ["Tuple", ...node?.[2]?.[1].slice(1)]], topLevelPrefixStrings, prefixStrings);
    } if (node?.[2]?.[0] === "Delimiter" && node?.[2]?.[1]?.[0] === "Sequence") {
      return mj2gl([node?.[1], ...node?.[2]?.[1].slice(1)], topLevelPrefixStrings, prefixStrings);
    } if (node?.[2]?.[0] === "Delimiter" && (node?.[1] in operationDict || Object.hasOwn(symbolsMap, parseMjSymbol(node?.[1])))) {
      return mj2gl([node?.[1], node?.[2]?.[1]], topLevelPrefixStrings, prefixStrings);
    }
    return mj2gl(["Multiply", ...node.slice(1)], topLevelPrefixStrings, prefixStrings)
  },
  "Delimiter": (node, topLevelPrefixStrings, prefixStrings) => mj2gl(node[1], topLevelPrefixStrings, prefixStrings),
  "Sequence": (node, topLevelPrefixStrings, prefixStrings) => mj2gl(["Tuple", ...node.slice(1)], topLevelPrefixStrings, prefixStrings),
  "Tuple": (node, topLevelPrefixStrings, prefixStrings) => "to_tuple(" + node.slice(1).map(value => mj2gl(value, topLevelPrefixStrings, prefixStrings)).join(",") + ")",
  "Sum": (node, topLevelPrefixStrings, prefixStrings) => {
    const loopVariable = node?.[2]?.[1];
    const newPrefixStrings = [];
    const currentLoopID = glslLoopID;
    glslLoopID++;
    const innerGLSL = mj2gl(node?.[1], topLevelPrefixStrings, newPrefixStrings);
    const loopVariableDeclaration = fixPad(`
      float ${loopVariable} = 0.0;
    `);
    if (!prefixStrings.includes(loopVariableDeclaration)) {
      topLevelPrefixStrings.push(loopVariableDeclaration);
      topLevelPrefixStrings.push(fixPad(`
        addable loop_${currentLoopID} = addable_zero;
      `));
    }
    prefixStrings.push(fixPad(`
      loop_${currentLoopID} = addable_zero;
      for (float ${loopVariable} = ${mj2gl(node?.[2]?.[2], null, null)}; ${loopVariable} <= ${mj2gl(node?.[2]?.[3], null, null)}; ${loopVariable}++) {
        ${newPrefixStrings.join("\n").split("\n").join(`
        `)}
        loop_${currentLoopID} = summation_add(loop_${currentLoopID}, ${innerGLSL});
      }
      `));
    return `convert_addable(loop_${currentLoopID}, ${innerGLSL})`;
  },
  "Factorial": (node, topLevelPrefixStrings, prefixStrings) => `factorial(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)})`,
  "Product": (node, topLevelPrefixStrings, prefixStrings) => {
    const loopVariable = node?.[2]?.[1];
    const newPrefixStrings = [];
    const currentLoopID = glslLoopID;
    glslLoopID++;
    const innerGLSL = mj2gl(node?.[1], topLevelPrefixStrings, newPrefixStrings);
    const loopVariableDeclaration = fixPad(`
      float ${loopVariable} = 0.0;
    `);
    if (!prefixStrings.includes(loopVariableDeclaration)) {
      topLevelPrefixStrings.push(loopVariableDeclaration);
      topLevelPrefixStrings.push(fixPad(`
        multiplicable loop_${currentLoopID} = multiplicable_one;
      `));
    }
    
    prefixStrings.push(fixPad(`
      loop_${currentLoopID} = multiplicable_one;
      for (float ${loopVariable} = ${mj2gl(node?.[2]?.[2], null, null)}; ${loopVariable} <= ${mj2gl(node?.[2]?.[3], null, null)}; ${loopVariable}++) {
        ${newPrefixStrings.join("\n").split("\n").join(`
        `)}
        loop_${currentLoopID} = product_multiply(loop_${currentLoopID}, ${innerGLSL});
      }`));
    return `convert_multiplicable(loop_${currentLoopID}, ${innerGLSL})`;
  },
  "Determinant": (node, topLevelPrefixStrings, prefixStrings) => `determinant(${mj2gl(node[1], topLevelPrefixStrings, prefixStrings)})`,
}

function mj2gl(node, topLevelPrefixStrings, prefixStrings) {
  if (Array.isArray(node)) {
    if (node[0] in operationDict) {
      return operationDict[node[0]](node, topLevelPrefixStrings, prefixStrings);
    } else {
      if (node[0] === "Error") {
        return node;
      }
      const functionSymbol = parseMjSymbol(node[0]);
      if (!symbolsMap[functionSymbol]) {
        return `ERROR(${node[0]} is not defined)`;
      } else {
        return functionSymbol+"(" + node.slice(1).map((child, index) =>
          symbolsMap[functionSymbol].inputSignature[index] === "complex" &&
          symbolsMap[functionSymbol].inputSignature.length === node.slice(1).length ?
          `injection_map(${mj2gl(child, topLevelPrefixStrings, prefixStrings)})` :
          mj2gl(child, topLevelPrefixStrings, prefixStrings)).join(",") + ")";
      }
    }
  } else if (typeof node === "number"){
    const strRep = node.toString();
    const strFormat = strRep.includes(".") ? strRep : strRep + ".0";
    return prefixStrings === null ? strFormat : `float_identity(${strFormat})`;
  } else if (["x","y","t","Pi","ExponentialE"].includes(node)){
    return node;
  } else {
    return node;
  }
}

function parseConstantExpression(node) {
  if (Array.isArray(node)) {
    return "start_" + node.map(parseConstantExpression).join("_") + "_end";
  } else {
    return node;
  }
}

function parseMjSymbol(node) {
  if (Array.isArray(node)) {
    if (node[0] === "Subscript") {
      return `${parseMjSymbol(node[1])}_${parseSubscript(node[2])}`;
    } 
    return `(Error: expected symbol but got ${node})`;
  }
  return node;
}

function declareFunctions(definitionElements) {
  const computeEngine = new ComputeEngine();

  const cartesianProductSymbol = {
    name: "CartesianProduct",
    latexTrigger: ["\\times"],
    kind: "infix",
    associativity: "right", 
    precedence: 390,
  };

  const filterPredicates = [
    x => !["Multiply"].includes(x.name),
  ];

  computeEngine.latexDictionary = new LatexSyntax({
    dictionary: [
      cartesianProductSymbol,
    ]
  });
  MathfieldElement.computeEngine = computeEngine;

  const functionDeclarations = [];
  const allSignatures = new Set(["float_float_float"]);

  for (let definitionElement of definitionElements) {
    const symbolElement =
      definitionElement.querySelector(".user-function-symbol");
    const equationElement =
      definitionElement.querySelector(".user-function-equation");
    const inputsElement =
      definitionElement.querySelector(".user-function-inputs");
    const functionSymbol = parseMjSymbol(computeEngine.parse(processLatex(symbolElement.getValue()), {form: 'raw'}).json);
    const functionInputs =
      computeEngine.parse(processLatex(inputsElement.getValue()), {form: 'raw'}).json;
    const variables =
      Array.isArray(functionInputs)
        && Array.isArray(functionInputs[1])
        && functionInputs[1][0] === "Sequence"
        ? functionInputs[1].slice(1).map(parseMjSymbol)
        : [parseMjSymbol(functionInputs)];

    const mathjson2glsl = {
      '"B_doublestruck"': "bool",
      '"RealNumbers"': "float",
      '["Power","RealNumbers",1]': "float",
      '["Power","RealNumbers",2]': "vec2",
      '["Power","RealNumbers",3]': "vec3",
      '["Power","RealNumbers",4]': "vec4",
      '["Power","RealNumbers",["Multiply",2,2]]': 'mat2',
      '["Power","RealNumbers",["Multiply",3,3]]': 'mat3',
      '["Power","RealNumbers",["Multiply",4,4]]': 'mat4',
      '["Power","RealNumbers",["Multiply",2,3]]': 'mat2x3',
      '["Power","RealNumbers",["Multiply",2,4]]': 'mat2x4',
      '["Power","RealNumbers",["Multiply",3,2]]': 'mat3x2',
      '["Power","RealNumbers",["Multiply",3,4]]': 'mat3x4',
      '["Power","RealNumbers",["Multiply",4,2]]': 'mat4x2',
      '["Power","RealNumbers",["Multiply",4,3]]': 'mat4x3',
      '"ComplexNumbers"': "complex",
    }

    const inputSignatureElement =
      definitionElement.querySelector(".user-function-input-signature");
    const inputSignatureTreeLatex = inputSignatureElement.getValue();
    const inputSignatureTree = computeEngine.parse(inputSignatureTreeLatex, {form: 'raw'}).json;

    let currentNode = inputSignatureTree;
    const inputSignature = Object.hasOwn(mathjson2glsl, JSON.stringify(inputSignatureTree)) ?
      [mathjson2glsl[JSON.stringify(inputSignatureTree)]] :
      inputSignatureTree.slice(1).map(node => mathjson2glsl[JSON.stringify(node)])

    const outputSignatureElement =
      definitionElement.querySelector(".user-function-output-signature");
    const outputSignatureTreeLatex = outputSignatureElement.getValue();
    const outputSignatureTree = computeEngine.parse(outputSignatureTreeLatex, {form: 'raw'}).json;
    currentNode = outputSignatureTree;
    const outputSignature = Object.hasOwn(mathjson2glsl, JSON.stringify(outputSignatureTree)) ?
      [mathjson2glsl[JSON.stringify(outputSignatureTree)]] :
      outputSignatureTree.slice(1).map(node => mathjson2glsl[JSON.stringify(node)]);


    if (inputSignature.length > 1) {
      allSignatures.add(inputSignature.join("_"));
    }

    if (outputSignature.length > 1) {
      allSignatures.add(outputSignature.join("_"));
    }

    functionDeclarations.push({
      equationElement,
      functionSymbol,
      variables,
      inputSignature,
      outputSignature
    });

    symbolsMap[functionSymbol] = {
      nativeElement: equationElement,
      inputSignature,
      outputSignature
    };
  }

  return {functionDeclarations, allSignatures};
}

function defineConstants(constantElements) {
  const computeEngine = new ComputeEngine();
  return constantElements.map(constantElement => {
    const symbolElement = constantElement.querySelector(".user-constant-symbol");
    const valueElement = constantElement.querySelector(".user-constant-value");
    const symbolString = parseMjSymbol(computeEngine.parse(processLatex(symbolElement.getValue()), {form: 'raw'}).json);
    const valueString = mj2gl(JSON.parse(valueElement.getValue("math-json")), null, null);
    return fixPad(`
      #define ${symbolString} ${valueString}`);
  });
}

function generateFunctions(
  functionDeclarations,
  allSignatures,
  definitionElements,
  equationComputeEngine,
) {
  const structDeclarationStrings = Array.from(allSignatures).map(structName => fixPad(`
    struct ${structName} {
      ${structName.split("_").map((type, i) => `${type} arg${i};`).join(`
      `)}
    };`
  ));

  const functionDeclarationStrings = Array.from(allSignatures).map(structName => fixPad(`
    ${structName} to_tuple(${structName.split("_").map((type, i) => `${type} arg${i}`).join(", ")}){
      return ${structName}(${structName.split("_").map((type, i) => `arg${i}`).join(", ")});
    }`)
  ).concat(functionDeclarations.toReversed().map(({
    equationElement,
    functionSymbol,
    variables,
    inputSignature,
    outputSignature,
  }) => {
    const prefixStrings = []
    const topLevelPrefixStrings = [];
    const latex = processLatex(equationElement.getValue());
    const mathJSON = equationComputeEngine.parse(latex, {form: 'raw'}).json
    const glsl = mj2gl(mathJSON, topLevelPrefixStrings, prefixStrings)
    return fixPad(`
        ${outputSignature.join("_")} ${functionSymbol}(${
          variables.map((variable, i) => `${inputSignature[i]} ${variable}`).join(", ")
        }) {
          ${topLevelPrefixStrings.join("\n").split("\n").join(`
          `)}
          ${prefixStrings.join("\n").split("\n").join(`
          `)}
          return ${glsl};
        }`) + (inputSignature.length > 1 ? "\n" + fixPad(`
        ${outputSignature.join("_")} ${functionSymbol}(${inputSignature.join("_")} tuple) {
          return ${functionSymbol}(${inputSignature.map((_, i) => `tuple.arg${i}`).join(", ")});
        }`) : "") + "\n" + (
          Object.hasOwn(compIterations, functionSymbol) ?
            (compIterations[functionSymbol].map(({symbol, amount}) => (
              inputSignature.length > 1 ? fixPad(`
        ${outputSignature.join("_")} ${symbol}_iterate_${parseConstantExpression(amount)}(${
          inputSignature.map((type, i) => `${type} arg${i}`).join(", ")
        }) {
          ${outputSignature.join("_")} value = to_tuple(${inputSignature.map((type, i) => `arg${i}`).join(",")});
          for (float loopIndex = 0.0; loopIndex < ${mj2gl(amount, null, null)}; loopIndex++) {
            value = ${symbol}(value);
          }
          return value;
        }`) : "") + "\n" + fixPad(`
        ${outputSignature.join("_")} ${symbol}_iterate_${parseConstantExpression(amount)}(${inputSignature.join("_")} arg) {
          ${outputSignature.join("_")} value = arg;
          for (float loopIndex = 0.0; loopIndex < ${mj2gl(amount, null, null)}; loopIndex++) {
            value = ${symbol}(value);
          }
          return value;
        }`))).join("") : "")
  }).toReversed());

  const iterationDeclarationStrings = [];
  return {structDeclarationStrings, functionDeclarationStrings, iterationDeclarationStrings};
}

function generateGLSL() {
  glslLoopID = 0;
  compIterations = {};
  sumIterations = {};
  prodIterations = {};
  symbolsMap = {};
  symbolLineMap = new Map();

  const constantElements =
    Array.from(document.querySelectorAll(".user-constant-definition"));
  const constantDefinitionStrings = defineConstants(constantElements);

  const definitionElements =
    Array.from(document.querySelectorAll(".user-function-definition")).toReversed();
  const {functionDeclarations, allSignatures} = declareFunctions(definitionElements);

  const equationComputeEngine = new ComputeEngine();

  equationComputeEngine.declare("CustomBoolean", `(x: number)-> number`);
  equationComputeEngine.declare("Predicate", `(x: number)-> number`);
  equationComputeEngine.declare("CustomImaginaryUnit", "number");

  let symbols = [
    {
      name: "CustomImaginaryUnit",
      latexTrigger: "i",
      kind: "symbol",
    },
    {
      name: "CustomBoole",
      openTrigger: "\\llbracket",
      closeTrigger: "\\rrbracket",
      kind: "matchfix",
      parse: (e, n) => ["CustomBoolean", n]
    },
    {
      name: "CustomBoolean",
      kind: "function",
    },
  ];

  let declared = new Set();
  for (let {functionSymbol, variables} of functionDeclarations) {
    const symbolString = parseMjSymbol(functionSymbol);

    if (!declared.has(symbolString)) {
      equationComputeEngine.declare(symbolString, `(x:number)->number`);
      declared.add(symbolString);
    }
  }

  const dictionary = [
      ...LATEX_DICTIONARY,
      ...symbols
    ];
  equationComputeEngine.latexDictionary = new LatexSyntax({dictionary});
  brightnessEquationElement.inlineShortcuts = {
    ...brightnessEquationElement.inlineShortcuts,
    ...EQUATION_INLINE_SHORTCUTS,
  };

  const latex = processLatex(brightnessEquationElement.getValue());
  const mathJSON = equationComputeEngine.parse(latex, {form: 'raw'}).json;
  const prefixStrings = [];
  const topLevelPrefixStrings = [];
  const mainOutputExpression = mj2gl(mathJSON, topLevelPrefixStrings, prefixStrings);

  const {
    structDeclarationStrings,
    functionDeclarationStrings,
    iterationDeclarationStrings
  } = generateFunctions(
    functionDeclarations,
    allSignatures,
    definitionElements,
    equationComputeEngine
  );

  const vertSrc = fixPad(`
    #version 300 es
    precision highp float;
    uniform mat4 uModelViewMatrix;
    uniform mat4 uProjectionMatrix;
    in vec3 aPosition;
    in vec2 aTexCoord;
    out vec2 vTexCoord;

    void main() {
      vTexCoord = aTexCoord;
      vec4 positionVec4 = vec4(aPosition, 1.0);
      gl_Position = uProjectionMatrix * uModelViewMatrix * positionVec4;
    }`);

  let fragSrc = fixPad(`
    #version 300 es
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif
    precision mediump int;

    #define Pi 3.1415926538
    #define ExponentialE 2.7182818284
    #define e 2.7182818284
    #define CustomImaginaryUnit complex(0.0, 1.0)
    #define i complex(0.0, 1.0)
    #define addable_zero addable(complex(0., 0.), 0., mat2(0.), mat3(0.), mat4(0.), vec2(0.), vec3(0.), vec4(0.))
    #define multiplicable_one multiplicable(complex(1., 0.), 1., mat2(1.), mat3(1.), mat4(1.))

    #define MAX_MATRIX_POWER_ITERATIONS 8.0

    ${
      constantDefinitionStrings.join(`
    `)}

    precision highp float;
    uniform float width;
    uniform float height;
    uniform float time;
    uniform float max_value;
    uniform float min_value;
    uniform float min_x;
    uniform float max_x;
    uniform float min_y;
    uniform float max_y;
    uniform float unit_t;
    in vec2 vTexCoord;
    out vec4 fragColor;

    struct complex {
      float re;
      float im;
    };

    struct addable {
      complex c;
      float f;
      mat2 a2;
      mat3 a3;
      mat4 a4;
      vec2 v2;
      vec3 v3;
      vec4 v4;
    };
    struct multiplicable {
      complex c;
      float f;
      mat2 a2;
      mat3 a3;
      mat4 a4;
    };

    ${
      structDeclarationStrings.map(declaration => declaration.split("\n").join(`
    `)).join(`
    `)}

    float float_identity(float x) {
      return x;
    }
    float real_part(float x) {
      return x;
    }
    float real_part(complex z) {
      return z.re;
    }
    float imaginary_part(float x) {
      return 0.0;
    }
    float imaginary_part(complex z) {
      return z.im;
    }
    complex injection_map(float x) {
      return complex(x, 0.0);
    }
    complex injection_map(complex z) {
      return z;
    }
    float my_abs(float x) {
      return abs(x);
    }
    float my_abs(complex z) {
      return sqrt(z.re * z.re + z.im * z.im);
    }
    complex negate(complex z) {
      return complex(-z.re, -z.im);
    }
    float negate(float x) {
      return -1. * x;
    }
    mat2 negate(mat2 m) {
      return -1. * m;
    }
    mat3 negate(mat3 m) {
      return -1. * m;
    }
    mat4 negate(mat4 m) {
      return -1. * m;
    }
    vec2 negate(vec2 v) {
      return -1. * v;
    }
    vec3 negate(vec3 v) {
      return -1. * v;
    }
    vec4 negate(vec4 v) {
      return -1. * v;
    }
    complex add(float left, complex right) {
      return complex(left + right.re, right.im);
    }
    complex add(complex left, float right) {
      return complex(right + left.re, left.im);
    }
    complex add(complex left, complex right) {
      return complex(left.re + right.re, left.im + right.im);
    }
    ${
      PRIMITIVE_ADDABLE_TYPES.map(type => fixPad(`
        ${type} add(${type} left, ${type} right) {
          return left + right;
        }
    `).split("\n").join(`
    `)).join(`
    `)}
    complex multiply(complex left, float right) {
      return complex(right * left.re, right * left.im);
    }
    complex multiply(float left, complex right) {
      return complex(left * right.re, left * right.im);
    }
    complex multiply(complex left, complex right) {
      return complex(
        left.re * right.re - left.im * right.im,
        left.re * right.im + left.im * right.re
      );
    }
    // matrices in GLSL are backwards... sad...
    // writing multiplication as right * left for this reason...
    ${
      PRIMITIVE_MULTIPLICABLE_TYPE_TRIPLES.map(([leftType, rightType, resultType]) => fixPad(`
        ${resultType} multiply(${leftType} left, ${rightType} right) {
          return right * left;
        }
    `).split("\n").join(`
    `)).join(`
    `)}
    float multiply(vec2 left, vec2 right) {
      return dot(left,right);
    }
    float multiply(vec3 left, vec3 right) {
      return dot(left,right);
    }
    float multiply(vec4 left, vec4 right) {
      return dot(left,right);
    }
    mat2 divide(mat2 left, float right) {
      return left / right;
    }
    mat3 divide(mat3 left, float right) {
      return left / right;
    }
    mat4 divide(mat4 left, float right) {
      return left / right;
    }
    vec2 divide(vec2 left, float right) {
      return left / right;
    }
    vec3 divide(vec3 left, float right) {
      return left / right;
    }
    vec4 divide(vec4 left, float right) {
      return left / right;
    }
    complex divide(complex left, float right) {
      return complex(left.re / right, left.im / right);
    }
    complex divide(float left, complex right) {
      return complex(
        right.re * left        / (right.re * right.re + right.im * right.im),
        -1.0 * right.im * left / (right.re * right.re + right.im * right.im)
      );
    }
    complex divide(complex left, complex right) {
      return complex(
        (left.re * right.re + left.im * right.im) /
          (right.re * right.re + right.im * right.im),
        (left.im * right.re - left.re * right.im) /
          (right.re * right.re + right.im * right.im)
      );
    }
    float divide(float left, float right) {
      return left / right;
    }
    float power_0(float left) {
      return 1.0;
    }
    complex power_0(complex left) {
      return complex(1.0, 0.0);
    }
    mat2 power_0(mat2 left) {
      return mat2(1.);
    }
    mat3 power_0(mat3 left) {
      return mat3(1.);
    }
    mat4 power_0(mat4 left) {
      return mat4(1.);
    }
    float power_1(float left) {
      return left;
    }
    complex power_1(complex left) {
      return left;
    }
    mat2 power_1(mat2 left) {
      return left;
    }
    mat3 power_1(mat3 left) {
      return left;
    }
    mat4 power_1(mat4 left) {
      return left;
    }
    float power_2(float left) {
      return left * left;
    }
    complex power_2(complex left) {
      return multiply(left, left);
    }
    mat2 power_2(mat2 left) {
      return left * left;
    }
    mat3 power_2(mat3 left) {
      return left * left;
    }
    mat4 power_2(mat4 left) {
      return left * left;
    }
    float power_3(float left) {
      return left * left * left;
    }
    complex power_3(complex left) {
      return multiply(left, multiply(left, left));
    }
    mat2 power_3(mat2 left) {
      return left * left * left;
    }
    mat3 power_3(mat3 left) {
      return left * left * left;
    }
    mat4 power_3(mat4 left) {
      return left * left * left;
    }
    float power_4(float left) {
      return power_2(power_2(left));
    }
    complex power_4(complex left) {
      return power_2(power_2(left));
    }
    mat2 power_4(mat2 left) {
      return power_2(power_2(left));
    }
    mat3 power_4(mat3 left) {
      return power_2(power_2(left));
    }
    mat4 power_4(mat4 left) {
      return power_2(power_2(left));
    }
    float power(float left, float right) {
      return left == 0.0 && right == 0.0 ? 1.0 : pow(left, right);
    }
    complex cis(float x) {
      return complex(cos(x), sin(x));
    }
    complex exponential(complex x) {
      return multiply(exp(x.re), cis(x.im));
    }
    float sec(float x) {
      return 1.0 / cos(x);
    }
    float asec(float x) {
      return acos(1.0 / x);
    }
    float csc(float x) {
      return 1.0 / sin(x);
    }
    float acsc(float x) {
      return asin(1.0 / x);
    }
    float cot(float x) {
      return cos(x) / sin(x);
    }
    float acot(float x) {
      return Pi / 2.0 - atan(x);
    }
    float my_log(float x) {
      return log(x);
    }
    complex my_log(complex z) {
      return complex(log(my_abs(z)), atan(z.im, z.re));
    }
    mat2 power(mat2 left, float right) {
      mat2 result_x = left;
      mat2 result_y = mat2(1.);
      float power = floor(right);
      for (float index = 0.0; index < MAX_MATRIX_POWER_ITERATIONS; index++) {
        result_y = (power > 1.0 && mod(power, 2.0) == 1.0) ? result_x * result_y : result_y;
        power = (power > 1.0 && mod(power, 2.0) == 1.0) ? power - 1.0 : power;
        result_x = (power > 1.0) ? result_x * result_x : result_x;
        power = (power > 1.0) ? power / 2.0 : power;
        if (power <= 1.0) {
          break;
        }
      }
      return floor(right) == 0.0 ? mat2(1.) : result_x * result_y;
    }
    complex power(complex left, float right) {
      if (left.im == 0.0 && left.re == 0.0 && right == 0.0) {
        return complex(1.0, 0.0);
      }
      return exponential(multiply(right, complex(log(my_abs(left)), atan(left.im, left.re))));
    }
    complex power(float left, complex right) {
      return multiply(pow(left, right.re), cis(right.im * log(left)));
    }
    complex power(complex left, complex right) {
      if (left.im == 0.0 && left.re == 0.0 && right.im == 0.0 && right.re == 0.0) {
        return complex(1.0, 0.0);
      }
      return exponential(multiply(right, complex(log(my_abs(left)), atan(left.im, left.re))));
    }
    float factorial(float x) {
      // 21! is larger than the maximum precision so we stop the loop at 21
      float result = 1.0;
      for (float factorial_index = 2.0; factorial_index <= min(22.0, x); factorial_index++) {
        result *= factorial_index;
      }
      return result;
    }
    float my_abs(mat2 m) {
      return determinant(m);
    }
    float my_abs(mat3 m) {
      return determinant(m);
    }
    float my_abs(mat4 m) {
      return determinant(m);
    }
    addable summation_add(addable x, complex y) {
      return addable(add(x.c, y), 0., mat2(0.), mat3(0.), mat4(0.), vec2(0.), vec3(0.), vec4(0.));
    }
    addable summation_add(addable x, float y) {
      return addable(complex(0.,0.), x.f + y, mat2(0.), mat3(0.), mat4(0.), vec2(0.), vec3(0.), vec4(0.));
    }
    addable summation_add(addable x, mat2 y) {
      return addable(complex(0.,0.), 0., x.a2 + y, mat3(0.), mat4(0.), vec2(0.), vec3(0.), vec4(0.));
    }
    addable summation_add(addable x, mat3 y) {
      return addable(complex(0.,0.), 0., mat2(0.), x.a3 + y, mat4(0.), vec2(0.), vec3(0.), vec4(0.));
    }
    addable summation_add(addable x, mat4 y) {
      return addable(complex(0.,0.), 0., mat2(0.), mat3(0.), x.a4 + y, vec2(0.), vec3(0.), vec4(0.));
    }
    addable summation_add(addable x, vec2 y) {
      return addable(complex(0.,0.), 0., mat2(0.), mat3(0.), mat4(0.), x.v2 + y, vec3(0.), vec4(0.));
    }
    addable summation_add(addable x, vec3 y) {
      return addable(complex(0.,0.), 0., mat2(0.), mat3(0.), mat4(0.), vec2(0.), x.v3 + y, vec4(0.));
    }
    addable summation_add(addable x, vec4 y) {
      return addable(complex(0.,0.), 0., mat2(0.), mat3(0.), mat4(0.), vec2(0.), vec3(0.), x.v4 + y);
    }
    complex convert_addable(addable x, complex y) {
      return x.c;
    }
    float convert_addable(addable x, float y) {
      return x.f;
    }
    mat2 convert_addable(addable x, mat2 y) {
      return x.a2;
    }
    mat3 convert_addable(addable x, mat3 y) {
      return x.a3;
    }
    mat4 convert_addable(addable x, mat4 y) {
      return x.a4;
    }
    vec2 convert_addable(addable x, vec2 y) {
      return x.v2;
    }
    vec3 convert_addable(addable x, vec3 y) {
      return x.v3;
    }
    vec4 convert_addable(addable x, vec4 y) {
      return x.v4;
    }
    multiplicable product_multiply(multiplicable x, complex y) {
      return multiplicable(multiply(x.c, y), 0., mat2(0.), mat3(0.), mat4(0.));
    }
    multiplicable product_multiply(multiplicable x, float y) {
      return multiplicable(complex(0.0, 0.0), x.f * y, mat2(0.), mat3(0.), mat4(0.));
    }
    multiplicable product_multiply(multiplicable x, mat2 y) {
      return multiplicable(complex(0.0, 0.0), 0., x.a2 * y, mat3(0.), mat4(0.));
    }
    multiplicable product_multiply(multiplicable x, mat3 y) {
      return multiplicable(complex(0.0, 0.0), 0., mat2(0.), x.a3 * y, mat4(0.));
    }
    multiplicable product_multiply(multiplicable x, mat4 y) {
      return multiplicable(complex(0.0, 0.0), 0., mat2(0.), mat3(0.), x.a4 * y);
    }
    complex convert_multiplicable(multiplicable x, complex y) {
      return x.c;
    }
    float convert_multiplicable(multiplicable x, float y) {
      return x.f;
    }
    mat2 convert_multiplicable(multiplicable x, mat2 y) {
      return x.a2;
    }
    mat3 convert_multiplicable(multiplicable x, mat3 y) {
      return x.a3;
    }
    mat4 convert_multiplicable(multiplicable x, mat4 y) {
      return x.a4;
    }

    ${
      functionDeclarationStrings.map(declaration => declaration.split("\n").join(`
    `)).join(`
    `)}

    ${
      iterationDeclarationStrings.map(declaration => declaration.split("\n").join(`
    `)).join(`
    `)}

    ${mainOutputGLSLSignature} main_output(${mainInputGLSLSignature}) {
      ${topLevelPrefixStrings.join("\n").split("\n").join(`
      `)}
      ${prefixStrings.join("\n").split("\n").join(`
      `)}
      return ${mainOutputExpression};
    }

    void main() {
      float x = min_x + (max_x - min_x) * gl_FragCoord.x / width;
      float y = min_y + (max_y - min_y) * gl_FragCoord.y / height;
      float t = time * unit_t;
      ${mainOutputGLSLSignature} outputValue = main_output(${mainInputGLSLVariables});
      ${mainOutputGLSLSignature === "float_float_float" ? 
          String.raw`vec3 colour = vec3(outputValue.arg0, outputValue.arg1, outputValue.arg2);` :
          String.raw`vec3 colour = vec3(outputValue);`
      }
      fragColor = vec4((colour - vec3(min_value))/(max_value-min_value), 1.0);
    }`);

  return [vertSrc, processGlsl(fragSrc)];
}

const clearDefinitionAndConstantElements = () => {
  const definitionParentElement = document.querySelector("#user-function-list");
  while (definitionParentElement?.lastChild?.nodeName !== "TEMPLATE") {
    definitionParentElement.removeChild(definitionParentElement.lastChild);
  }
  const constantParentElement = document.querySelector("#user-constant-list");
  while (constantParentElement?.lastChild?.nodeName !== "TEMPLATE") {
    constantParentElement.removeChild(constantParentElement.lastChild);
  }
}

const createNewFunctionDefinitionElement = () => {
  const clone =
    document.querySelector("#user-function-template").content.cloneNode(true);
  const readOnlyUserFunctionSymbol =
    clone.querySelector(".readonly-user-function-symbol");
  const parentElement =
    document.querySelector("#user-function-list");
  const inputSignatureMathfield =
    clone.querySelector(".user-function-input-signature");
  const outputSignatureMathfield =
    clone.querySelector(".user-function-output-signature");
  const userFunctionSymbolMathfield = clone.querySelector(".user-function-symbol");
  const userFunctionInputsMathfield = clone.querySelector(".user-function-inputs");
  const userEquationMathfield = clone.querySelector(".user-function-equation");
  clone.querySelector(".user-function-symbol")
    .oninput = (e) => readOnlyUserFunctionSymbol.innerText = e.target.value;
  clone.querySelector(".remove-button").onclick = (e) => {
    e.target.closest(".user-function-definition").remove();
  }
  const setupElement = () => {
    userFunctionSymbolMathfield.onfocus = () => {
      mathVirtualKeyboard.layouts = [romanLayout(false), greekLayout(false)];
    };
    userFunctionInputsMathfield.onfocus = () => {
      mathVirtualKeyboard.layouts = [romanLayout(false), greekLayout(false)];
    };
    userEquationMathfield.inlineShortcuts = {
      ...userEquationMathfield.inlineShortcuts,
      ...EQUATION_INLINE_SHORTCUTS,
    };
    userEquationMathfield.onfocus = () => {
      mathVirtualKeyboard.layouts = [
        romanLayout(true),
        greekLayout(true),
      ]
    };
    inputSignatureMathfield.inlineShortcuts = {
      ...SIGNATURE_INLINE_SHORTCUTS,
    };
    inputSignatureMathfield.onfocus = () => {
      mathVirtualKeyboard.layouts = signatureLayout;
    }
    outputSignatureMathfield.inlineShortcuts = {
      ...SIGNATURE_INLINE_SHORTCUTS,
    };
    outputSignatureMathfield.onfocus = () => {
      mathVirtualKeyboard.layouts = signatureLayout;
    }
  }
  clone.querySelector(".left-button").onclick = (e) => {
    e.target.closest(".user-function-definition")
      .previousElementSibling
      ?.before(e.target.closest(".user-function-definition"));
    setupElement();
  }
  clone.querySelector(".right-button").onclick = (e) => {
    e.target.closest(".user-function-definition")
      .nextElementSibling
      ?.after(e.target.closest(".user-function-definition"));
    setupElement();
  }
  parentElement.appendChild(clone);
  setupElement();
  document.querySelectorAll("math-field[readonly]").forEach(mf => mf.tabIndex = -1);
  return parentElement.lastElementChild;
};

document.querySelector("#add-user-function-button").onclick = () => {
  createNewFunctionDefinitionElement();
};

const createNewConstantDefinitionElement = () => {
  const clone = document.querySelector("#user-constant-template")
    .content.cloneNode(true);
  const parentElement = document.querySelector("#user-constant-list");
  const userConstantSymbolMathfield = clone.querySelector(".user-constant-symbol");
  const userConstantValueMathfield = clone.querySelector(".user-constant-value");
  clone.querySelector(".remove-button").onclick = (e) => {
    e.target.closest(".user-constant-definition").remove();
  }
  clone.querySelector(".left-button").onclick = (e) => {
    e.target.closest(".user-constant-definition")
      .previousElementSibling
      ?.before(e.target.closest(".user-constant-definition"));
  }
  clone.querySelector(".right-button").onclick = (e) => {
    e.target.closest(".user-constant-definition")
      .nextElementSibling
      ?.after(e.target.closest(".user-constant-definition"));
  }
  parentElement.appendChild(clone);
  userConstantSymbolMathfield.onfocus = () => {
    mathVirtualKeyboard.layouts = [romanLayout(false), greekLayout(false)];
  };
  userConstantValueMathfield.onfocus = () => {
    mathVirtualKeyboard.layouts = [romanLayout(true), greekLayout(true)];
  };
  document.querySelectorAll("math-field[readonly]")
    .forEach(mf => mf.tabIndex = -1);
  return parentElement.lastElementChild;
};

document.querySelector("#add-user-constant-button").onclick = () => {
  createNewConstantDefinitionElement();
};

function convertToJSON() {
  const settingsEntries = configSelectors
    .filter(selector => !document.querySelector(selector).hasAttribute("disabled"))
    .map(
      selector => [
        configSelectorsMap[selector].shortName,
        document.querySelector(selector).value
      ]
    );
  const settings = Object.fromEntries(settingsEntries);
  const functions = Array.from(
    document.querySelectorAll(".user-function-definition")
  ).map(definitionElement => 
    Object.fromEntries(
      functionSelectors.map(selector =>
        [
          functionSelectorsMap[selector],
          definitionElement.querySelector(selector).value
        ]
      )
    )
  );
  const constants = Array.from(
    document.querySelectorAll(".user-constant-definition")
  ).map(definitionElement =>
    Object.fromEntries(
      constantSelectors.map(selector =>
        [
          constantSelectorsMap[selector],
          definitionElement.querySelector(selector).value
        ]
      )
    )
  );
  const topLevelEntries = [
    [topLevelMap["settings"], settings],
    [topLevelMap["functions"], functions],
    [topLevelMap["constants"], constants],
  ];
  return JSON.stringify(Object.fromEntries(topLevelEntries));
}

document.querySelector("#save-button").onclick = () => {
  const content = convertToJSON();
  const a = document.createElement("a");
  const file = new Blob([content], {type: "text/plain"});
  a.href = URL.createObjectURL(file);
  a.download = "equation-shader.json";
  a.click();
};


async function loadExample(example) {
  const examplesPath = "/examples/";
  const valueToExampleFile = {
    "general-examples": null,
    "simple-example": "simple-example.json",
    "colour-example": "colour-example.json",
    "mandelbrot": "mandelbrot.json",
    "julia": "julia.json",
    "ray-tracing-1": "ray-tracing-1.json",
    "ray-tracing-2": "ray-tracing-2.json",
    "ray-tracing-3": "ray-tracing-3.json",
    "ray-marching-1": "ray-marching-1.json",
    "ray-marching-2": "ray-marching-2.json",
    "testing-examples": null,
    "complex-exponential": "complex-exponential.json",
    "complex-taylor-series": "complex-taylor-series.json",
    "matrix-exponential": "matrix-exponential.json",
    "complex-product-sum": "complex-product-sum.json",
    "matrix-product-sum": "matrix-product-sum.json",
  }

  const exampleFile = valueToExampleFile?.[example];

  if (!exampleFile) {
    // todo error management
    return;
  }

  document.querySelector("#load-example").value = example;

  const response = await fetch(examplesPath + exampleFile);
  if (!response.ok) {
    // todo handle error
    return;
  }
  const data = await response.json();
  loadEquationsFromObject(data);
}

function loadEquationsFromObject(data) {
  clearDefinitionAndConstantElements();
  for (let id of configSelectors) {
    document.querySelector(id).value =
      data?.[topLevelMap["settings"]]?.[configSelectorsMap[id].shortName]
      ?? configSelectorsMap[id].initial;
  }
  if (Array.isArray(data?.[topLevelMap["functions"]])) {
    for (let functionData of data?.[topLevelMap["functions"]]) {
      const newDefinitionElement = createNewFunctionDefinitionElement();
      for (let functionSelector of functionSelectors) {
        newDefinitionElement.querySelector(functionSelector).value =
          functionData?.[functionSelectorsMap[functionSelector]];
      }
    }
  }
  if (Array.isArray(data?.[topLevelMap["constants"]])) {
    for (let constantData of data?.[topLevelMap["constants"]]) {
      const newDefinitionElement = createNewConstantDefinitionElement();
      for (let constantSelector of constantSelectors) {
        newDefinitionElement.querySelector(constantSelector).value =
          constantData?.[constantSelectorsMap[constantSelector]];
      }
    }
  }
  updateModes();
  canvasWidth =
    window.parseInt(document.querySelector("#canvas-width-input").value);
  canvasHeight =
    window.parseInt(document.querySelector("#canvas-height-input").value);
  canvasFrameRate =
    window.parseInt(document.querySelector("#canvas-frame-rate-input").value);
}

function base64Encode(s) {
  return btoa(s).replaceAll("+", "-").replaceAll("/", "_");
}

function base64Decode(s) {
  return atob(s.replaceAll("-", "+").replaceAll("_", "/"));
}

document.querySelector("#copy-url-button").onclick = e => {
  const content = convertToJSON();
  const encodedContent = base64Encode(content);
  const urlWithData = window.location.origin + window.location.pathname + "?data=" + encodedContent;
  navigator.clipboard.writeText(urlWithData);
  const originalText = e.target.innerText;
  e.target.innerText = "URL with equation data copied!";
  setTimeout(() => {
    e.target.innerText = originalText;
  }, 3000);
}

document.querySelector("#colour-mode").onchange = updateModes;
document.querySelector("#animation-mode").onchange = updateModes;

function updateModes() {
  const colourMode = document.querySelector("#colour-mode").value;
  const animationMode = document.querySelector("#animation-mode").value;

  const mainName = document.querySelector("#main-function-name");
  const mainInput = document.querySelector("#main-function-input-signature");
  const mainOutput = document.querySelector("#main-function-output-signature");
  const mainDefinition = document.querySelector("#main-function-definition");

  const colourModeMapping = {
    "greyscale": [
      "Brightness",
      String.raw`\R`, "float",
    ],
    "rgb": [
      "Colour",
      String.raw`\R \times \R \times \R`,
      "float_float_float",
    ],
  };

  const animationModeMapping = {
    "video": [
      String.raw`\R \times \R \times \R`,
      "x, y, t",
      "float x, float y, float t",
    ],
    "image": [
      String.raw`\R \times \R`,
      "x, y",
      "float x, float y",
    ],
    "game": [
      String.raw`\R \times \R`,
      "x, y",
      "float x, float y",
    ],
  }

  const [
    name,
    outputSignature,
    outputGLSLSignature
  ] = colourModeMapping?.[colourMode] ?? colourModeMapping["greyscale"];

  const [
    inputSignature,
    inputVariables,
    inputGLSLSignature,
  ] = animationModeMapping?.[animationMode] ?? animationModeMapping["video"];

  const fullName = animationMode === "game" ? name + "_t" : name;

  mainName.value =
    String.raw`\mathrm{${fullName}}:`;
  mainOutput.value = outputSignature;
  mainInput.value = inputSignature;
  mainDefinition.value =
    String.raw`\mathrm{${fullName}}(${inputVariables}) = \;`;

  mainOutputGLSLSignature = outputGLSLSignature;
  mainInputGLSLSignature = inputGLSLSignature;
  mainInputGLSLVariables = inputVariables;

  if (animationMode === "video") {
    document.querySelector("#canvas-rendering-time-input").setAttribute("disabled", "");
    document.querySelector("#canvas-frame-rate-input").removeAttribute("disabled");
    document.querySelector("#unit-t").removeAttribute("disabled");
  } else if (animationMode === "image") {
    document.querySelector("#canvas-frame-rate-input").setAttribute("disabled", "");
    document.querySelector("#canvas-rendering-time-input").removeAttribute("disabled");
    document.querySelector("#unit-t").setAttribute("disabled", "");
  }
}

document.querySelector("#load-example").onchange = async e => {
  if (e.target.value === "") {
    return;
  }

  if (!window.confirm(
    "Loading an example will delete all equations on the page. " +
    "Are you sure you want to load an example?"
  )) {
    e.target.value = "";
    return;
  }

  window.location.replace(
    window.location.origin + window.location.pathname + "?example=" + e.target.value
  );
};

document.querySelector("#load-button").onclick = () => {
  if (!window.confirm(
    "Loading a file will delete all equations on the page. " +
    "Are you sure you want to load a new file?"
  )) {
    return;
  }
  let input = document.createElement("input");
  input.type = "file";
  input.multiple = false;
  input.accept = "application/json";
  input.onchange = () => {
    const file = Array.from(input.files)?.[0];
    const reader = new FileReader();
    reader.readAsText(file, "UTF-8");
    reader.onload = readerEvent => {
      loadEquationsFromObject(JSON.parse(readerEvent.target.result));
      //animate();
    }
  }
  input.click();
};

document.querySelectorAll("math-field[readonly]").forEach(mf => mf.tabIndex = -1);


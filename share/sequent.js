import * as P from "./parsing.js";

let greekLetters = {
    "a": "\\alpha ",
    "b": "\\beta ",
    "g": "\\gamma ",
    "d": "\\delta ",
    "e": "\\varepsilon ",
    "z": "\\zeta ",
    "h": "\\eta ",
    "q": "\\theta ",
    "i": "\\iota ",
    "k": "\\kappa ",
    "l": "\\lambda ",
    "m": "\\mu ",
    "n": "\\nu ",
    "x": "\\xi ",
    "p": "\\pi ",
    "r": "\\rho ",
    "s": "\\sigma ",
    "t": "\\tau ",
    "u": "\\upsilon ",
    "f": "\\varphi ",
    "c": "\\chi ",
    "y": "\\psi ",
    "w": "\\omega ",

    "G": "\\Gamma ",
    "D": "\\Delta ",
    "Q": "\\Theta ",
    "L": "\\Lambda ",
    "X": "\\Xi ",
    "P": "\\Pi ",
    "S": "\\Sigma ",
    "U": "\\Upsilon ",
    "F": "\\Phi ",
    "Y": "\\Psi ",
    "W": "\\Omega "
};

let doingDrag = false;

function isAlphaE(c) {
    return /^[A-Z]$/i.test(c);
}

function setPos(elem, v, s) {
    elem.style.left = (v.x / s) + "px";
    elem.style.top = (v.y / s) + "px";
}

function xy(X, Y) {
    return {
        x: X,
        y: Y
    };
}

function getClientMouse(e) {
    return xy(e.clientX, e.clientY);
}

function getTopLeft(elem) {
    return xy(elem.getBoundingClientRect().left, elem.getBoundingClientRect().top);
}

function getBottomRight(elem) {
    return xy(elem.getBoundingClientRect().right, elem.getBoundingClientRect().bottom);
}

function v_add(v, w) {
    return xy(v.x + w.x, v.y + w.y);
}

function v_sub(v, w) {
    return xy(v.x - w.x, v.y - w.y);
}

function v_scale(v, s) {
    return xy(v.x * s, v.y * s);
}

function v_0() {
    return xy(0, 0);
}

function lerp(t, a, b) {
    return b*t + a*(1 - t);
}

function invlerp(x, a, b) {
    return (x - a) / (b - a);
}

function v_lerp(t, v, w) {
    return xy(lerp(t.x, v.x, w.x), lerp(t.y, v.y, w.y));
}

function v_invlerp(x, v, w) {
    return xy(invlerp(x.x, v.x, w.x), invlerp(x.y, v.y, w.y));
}

function mkDragElem(elem, isCanvas) {
    let offset;

    elem.addEventListener("mousedown", startDrag);
    elem.addEventListener("mouseup", stopDrag);

    function startDrag(e) {
        if(e.button !== 0) return;
        if(doingDrag) return;
        doingDrag = true;

        if(elem !== document.activeElement) {
            document.activeElement.blur();
        }
        if(!isCanvas) {
            elem.focus();
        }

        e.preventDefault();

        offset = v_add(v_sub(getClientMouse(e), getTopLeft(elem)), isCanvas ? v_0() : getTopLeft(canvas));

        document.addEventListener("mousemove", doDrag);
    }

    function doDrag(e) {
        e.preventDefault();
        let s = isCanvas ? 1 : scale;
        let v = v_sub(getClientMouse(e), offset);
        setPos(elem, v, s);
    }

    function stopDrag(e) {
        if(e.button !== 0) return;
        doingDrag = false;
        document.removeEventListener("mousemove", doDrag);
    }
}

let canvas = document.getElementsByClassName("canvas")[0];
canvas.style["transform-origin"] = "0 0";
let scale = 1;
mkDragElem(canvas, true);

let cm = undefined;
canvas.oncontextmenu = e => {
    e.preventDefault();

    console.log(e.clientX);
    console.log(e.clientY);

    if(cm !== undefined) {
        cm.remove();
        cm = undefined;
    }

    cm = document.createElement("div");
    cm.classList.add("context-menu");
    document.body.append(cm);

    // TODO: prevent going off-screen
    let pos = getClientMouse(e);
    let spawnPos = v_sub(pos, getTopLeft(canvas));
    setPos(cm, pos, 1);

    let buttonBlock = document.createElement("div");
    buttonBlock.classList.add("context-menu-item");
    cm.append(buttonBlock);
    let buttonBlockText = document.createElement("p");
    buttonBlock.append(buttonBlockText);
    buttonBlockText.innerText = "Create Block";
    buttonBlock.onclick = e => {
        let block = mkSequentBlock();
        setPos(block, spawnPos, scale);
    };

    let buttonInference = document.createElement("div");
    buttonInference.classList.add("context-menu-item");
    cm.append(buttonInference);
    let buttonInferenceText = document.createElement("p");
    buttonInference.append(buttonInferenceText);
    buttonInferenceText.innerText = "Create Inference";
    buttonInference.onclick = e => {
        let inference = mkSequentInference();
        setPos(inference, spawnPos, scale);
    };
}

onmousedown = e => {
    if(e.button !== 0) return;
    setTimeout(() => {
        if(cm !== undefined) {
            cm.remove();
            cm = undefined;
        }
    }, 500);
};

addEventListener("wheel", e => {
    scale += -e.deltaY * 0.001;
    if(scale < 0.2) scale = 0.2;
    if(scale > 2) scale = 2;

    let mousePos = getClientMouse(e);
    let tl = getTopLeft(canvas);
    let br = getBottomRight(canvas);

    let t = v_invlerp(mousePos, tl, br);

    canvas.style["transform"] = `scale(${scale})`

    tl = getTopLeft(canvas);
    br = getBottomRight(canvas);
    let r = v_lerp(t, tl, br);
    let dir = v_sub(mousePos, r);
    setPos(canvas, v_add(tl, dir), 1);
});


let operatorChars = [ "!", "%", "^", "&", "*", "-", "+", "=", "/", "?", ":", "|", ",", "." ]

let operators = [
    [ "|-", 0 ],
    [ ",", 1 ],

    [ "|", 2 ],
    [ "+", 2 ],
    [ "&", 3 ],
    [ "*", 3 ],
];

let operatorsLatex = [
    "\\vdash",
    ",",
    "\\lor",
    "\\land"
]

const TOKEN_INPUT = 0;
const TOKEN_LETTER = 1;
const TOKEN_GREEK = 2;
const TOKEN_COMMA = 3;
const TOKEN_OP = 4;
const TOKEN_LPAREN = 5;
const TOKEN_RPAREN = 6;

const TOKEN_UNKNOWN = 999;
const TOKEN_INITIAL = 1000;

function parseTokenLetterPrime(token, s, str) {
    let c = P.peek(s);
    if(c !== "'") return token;
    P.pop(s);
    token.latex += "'";
    return token;
}

function parseTokenLetter(s) {
    let c = P.pop(s);
    let cc = P.peek(s);
    if(c !== cc || !greekLetters[c]) return parseTokenLetterPrime({ type: TOKEN_LETTER, latex: c }, s);
    P.pop(s);
    return parseTokenLetterPrime({ type: TOKEN_GREEK, latex: greekLetters[c] }, s);
}

function parseTokenOperator(s) {
    let found = false;
    let rindex = undefined;

    let buffer = "";

    while(P.peek(s)) {
        let bufferprime = buffer + P.peek(s);
        let ops = operators.filter(e => {
            let [op, index] = e;
            if(op === bufferprime) {
                rindex = index;
                found = true;
            }
            return op.startsWith(bufferprime);
        });

        if(ops.length === 0) {
            break;
        }

        P.pop(s);
        buffer = bufferprime;

        if(ops.length === 1 && ops[0][0] === bufferprime) {
            break;
        }
    }

    if(found) {
        return {
            type: TOKEN_OP,
            latex: operatorsLatex[rindex]
        };
    }

    // TODO: if not found, should parse the longest sequence of operator chars

    return {
        type: TOKEN_UNKNOWN,
        latex: buffer
    };
}

function parseToken(s) {
    P.skipWhitespace(s);
    let c = P.peek(s);

    // TODO: this is fishy
    if(!c) return {
        type: TOKEN_UNKNOWN,
        latex: ""
    };

    if(isAlphaE(c)) {
        return parseTokenLetter(s);
    }

    if(operatorChars.includes(c)) {
        return parseTokenOperator(s);
    }

    if(c === "(") {
        P.pop(s);
        return {
            type: TOKEN_LPAREN,
            latex: "("
        };
    }

    if(c === ")") {
        P.pop(s);
        return {
            type: TOKEN_RPAREN,
            latex: ")"
        };
    }

    return {
        type: TOKEN_UNKNOWN,
        latex: ""
    };
}

function parseMany(s, seq) {
    let list = [];

    function go() {
        let rest = P.rest(s);
        let token = parseToken(s);
        list.push(token);
        
        if(token.type === TOKEN_UNKNOWN) {
            token.type = TOKEN_INPUT;
            token.input = rest;
            token.latex = rest;
            token.latex = `\\class{sequent-unfinished}{${token.latex}}`;
            return;
        }

        P.skipWhitespace(s);

        if(P.peek(s)) {
            return go();
        }
        else {
            token.type = TOKEN_INPUT;
            token.input = rest;
            token.latex = `\\class{sequent-unfinished}{${token.latex}}`;
            return;
        }
    }

    go();

    seq.cursor += list.length - 1;
    return list;
}

function mkEmptySequent() {
    return {
        tokens: [ { type: TOKEN_INITIAL, latex: "" } ],
        cursor: 0
    };
}

function renderSequent(sequent, data, isEditing) {
    if(sequent.tokens[sequent.cursor].type !== TOKEN_INPUT) {
        sequent.tokens.splice(sequent.cursor + 1, 0, { type: TOKEN_INPUT, latex: "", input: "" });
        sequent.cursor += 1;
    }

    console.log(sequent);

    sequent.tokens[sequent.cursor].input += data;
    sequent.tokens = sequent.tokens.flatMap(t => t.type !== TOKEN_INPUT ? [t] : parseMany(P.mkStream(t.input), sequent));

    if(!isEditing) {
        sequent.tokens = sequent.tokens.filter(t => t.type !== TOKEN_INPUT || t.input);
        sequent.cursor = Math.min(sequent.cursor, sequent.tokens.length - 1);
    }

    let cursorLatex = isEditing ? "\\class{sequent-cursor}{}" : "";
    sequent.output = sequent.tokens.map(t => t.latex + (t === sequent.tokens[sequent.cursor] ? cursorLatex : "")).join(" ");
}

function setupSequentInput(div, render) {
    function onInput(e) {
        e.preventDefault();
        let data = e.data || e.dataTransfer.getData("text");
        if(!data) return;
        if(data.length === 0) return;

        if(!div.selectedSequent) div.selectedSequent = div.defaultSelectedSequent;
        renderSequent(div.selectedSequent, data, true);
        render(div);
    }

    function onFocus(e) {
        div.classList.add("inference-focus");
        if(!div.selectedSequent) return;
        renderSequent(div.selectedSequent, "", true);
        render(div);
    }

    function onBlur(e) {
        div.classList.remove("inference-focus");
        if(!div.selectedSequent) return;
        renderSequent(div.selectedSequent, "", false);
        render(div);
        div.selectedSequent = undefined;
    }

    div.addEventListener("input", onInput);
    div.addEventListener("focus", onFocus);
    div.addEventListener("blur", onBlur);
}

function mkSequentBlock() {
    let div = document.createElement("div");
    div.classList.add("inference");
    div.setAttribute("contenteditable", "true");

    div.sequent = mkEmptySequent();
    div.defaultSelectedSequent = div.sequent;

    function render(div) {
        if(!div.sequent.output) {
            div.innerText = String.raw`\(\class{sequent-blank}{AAAAAAAA}\)`
        }
        else {
            div.innerText = String.raw`\(${div.sequent.output}\)`;
        }
        MathJax.typeset();
    }

    setupSequentInput(div, render);

    canvas.append(div);
    mkDragElem(div, false);

    setTimeout(() => {
        render(div);
    }, 100);

    return div;
}

function premises2latex(amount) {
    if(amount === 0) {
        return String.raw`\AxiomC{}\UnaryInfC`;
    }
    else if(amount === 1) {
        return String.raw`\UnaryInfC`;
    }
    else if(amount === 2) {
        return String.raw`\BinaryInfC`;
    }
    else if(amount === 3) {
        return String.raw`\TrinaryInfC`;
    }
    else if(amount === 4) {
        return String.raw`\QuaternaryInfC`;
    }
    else if(amount === 5) {
        return String.raw`\QuinaryInfC`;
    }
    else {
        throw new Error("its joever");
    }
}

function mkSequentInference() {
    let div = document.createElement("div");
    div.classList.add("inference");
    div.setAttribute("contenteditable", "true");

    div.premises = [mkEmptySequent()];
    div.conclusion = mkEmptySequent();
    div.defaultSelectedSequent = div.conclusion;

    let math  = document.createElement("div");
    math.classList.add("inference-math");
    div.append(math);

    let slide = document.createElement("div");
    slide.setAttribute("contenteditable", "false");
    slide.classList.add("inference-slide");
    div.append(slide);

    let slidePlus = document.createElement("div");
    slidePlus.classList.add("inference-slide-item");
    slide.append(slidePlus);
    slidePlus.style["padding"] = "3px 5px 5px 3px";
    let slidePlusText = document.createElement("p");
    slidePlus.append(slidePlusText);
    slidePlusText.innerText = "+";
    slidePlus.onclick = e => {
        if(div.premises.length >= 5) return;
        div.premises.push(mkEmptySequent());
        render(div);
    };

    let slideMinus = document.createElement("div");
    slideMinus.classList.add("inference-slide-item");
    slide.append(slideMinus);
    slideMinus.style["padding"] = "3px 5px 5px 3px";
    let slideMinusText = document.createElement("p");
    slideMinus.append(slideMinusText);
    slideMinusText.innerText = "-";
    slideMinus.onclick = e => {
        if(div.premises.length <= 0) return;
        div.premises.splice(div.premises.length - 1, 1);
        render(div);
    }

    function render(div) {
        let premisesLatex = div.premises.map((p, i) => {
            let latex = p.output || "\\class{sequent-blank}{AAAAAAAA}";
            return `\\AxiomC{$\\class{inference-premise-${i}}{${latex}}$}`;
        }).join("\n");

        let conclusionCommand = premises2latex(div.premises.length);
        let conclusionLatex = div.conclusion.output || "\\class{sequent-blank}{AAAAAAAA}";

        let result = "\\(\\begin{prooftree}"
                   + premisesLatex
                   + `${conclusionCommand}{$\\class{inference-conclusion}{${conclusionLatex}}$}`
                   + "\\end{prooftree}\\)";
        math.innerText = result;

        MathJax.typeset();

        div.premises.map((p, i) => {
            let divp = div.getElementsByClassName(`inference-premise-${i}`)[0];
            divp.onclick = () => {
                console.log("CLICK");
                div.blur();
                div.selectedSequent = div.premises[i];
                div.focus();
            };
        });

        let divc = div.getElementsByClassName("inference-conclusion")[0];
        divc.onclick = () => {
            div.blur();
            div.selectedSequent = div.conclusion;
            div.focus();
        }
    }

    setupSequentInput(div, render);

    canvas.append(div);
    mkDragElem(div, false);

    setTimeout(() => {
        render(div);
    }, 100);

    return div;
}

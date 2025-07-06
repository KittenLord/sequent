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

function mkDragElem(elem, isCanvas) {
    let offX, offY;

    elem.addEventListener("mousedown", startDrag);
    elem.addEventListener("mouseup", stopDrag);

    function startDrag(e) {
        if(doingDrag) return;
        doingDrag = true;
        elem.focus();

        e.preventDefault();
        offX = e.clientX - elem.getBoundingClientRect().left + (isCanvas ? 0 : canvas.getBoundingClientRect().left);
        offY = e.clientY - elem.getBoundingClientRect().top  + (isCanvas ? 0 : canvas.getBoundingClientRect().top);
        // elem.classList.add("dragging");
        document.addEventListener("mousemove", doDrag);
    }

    function doDrag(e) {
        e.preventDefault();
        let x = (e.clientX - offX) / (isCanvas ? 1 : scale);
        let y = (e.clientY - offY) / (isCanvas ? 1 : scale);
        elem.style.left = x + "px";
        elem.style.top = y + "px";
    }

    function stopDrag(e) {
        doingDrag = false;
        // div.classList.remove("dragging");
        document.removeEventListener("mousemove", doDrag);
    }
}

let canvas = document.getElementsByClassName("canvas")[0];
canvas.style["transform-origin"] = "0 0";
let scale = 1;
mkDragElem(canvas, true);

addEventListener("wheel", e => {
    scale += -e.deltaY * 0.001;
    if(scale < 0.2) scale = 0.2;
    if(scale > 2) scale = 2;
    canvas.style["transform"] = `scale(${scale})`
});

let div = document.createElement("div");
div.setAttribute("contenteditable", "true");
div.setAttribute("type", "text");
div.style["position"] = "absolute";
div.style["cursor"] = "grab";
div.style["background-color"] = "#ffffff";
div.style["padding"] = "8px";
div.style["min-height"] = "20px";
div.style["min-width"] = "100px";

div.innerText = "\\(\\Gamma\\)" 

canvas.append(div);
mkDragElem(div, false);

let block = {
    div: div,
    tokens: []
};

const TOKEN_INPUT = 0;
const TOKEN_LETTER = 1;
const TOKEN_GREEK = 2;
const TOKEN_COMMA = 3;
const TOKEN_UNKNOWN = 999;

let currentToken = {
    type: TOKEN_INPUT,
    input: "",
    latex: "",
};
currentToken = undefined;

function updateBlock(block) {
    let inner = block.tokens.map(t => t.latex).join(" ");
    block.div.innerText = "\\(" + inner + "\\)";
    MathJax.typeset();
}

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

function parseToken(s) {
    P.skipWhitespace(s);
    let c = P.peek(s);
    if(!c) return undefined;

    if(isAlphaE(c)) {
        return parseTokenLetter(s);
    }

    if(c === ",") {
        P.pop(s);
        return {
            type: TOKEN_COMMA,
            latex: ","
        };
    }

    return {
        type: TOKEN_UNKNOWN,
        latex: ""
    };
}

function parseMany(s) {
    let list = [];

    function go() {
        let rest = P.rest(s);
        let token = parseToken(s);
        console.log(token);
        list.push(token);
        
        if(token.type === TOKEN_UNKNOWN) {
            token.type = TOKEN_INPUT;
            token.input = rest;
            token.latex = rest;
            currentToken = token;
            return;
        }

        P.skipWhitespace(s);

        if(P.peek(s)) {
            go();
        }
        else {
            token.type = 0;
            token.input = rest;
            currentToken = token;
        }
    }

    go();
    return list;
}

div.addEventListener("input", e => {
    e.preventDefault();
    let data = e.data || e.dataTransfer.getData("text");
    if(!data) return;

    if(!currentToken) {
        currentToken = {
            type: 0,
            latex: "",
            input: "",
        };
        block.tokens.push(currentToken);
    }

    currentToken.input += data;

    block.tokens = block.tokens.flatMap(t => t.type !== 0 ? [t] : parseMany(P.mkStream(t.input)));

    updateBlock(block);
});


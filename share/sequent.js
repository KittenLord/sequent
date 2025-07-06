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


let operatorChars = [ "|", "-", "*", "&", "!", "+", "^", ":", "/", "," ]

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
    let buf = "";
    let candidate = undefined;
    let ambiguitySolved = false;
    do {
        buf += P.pop(s);
        let ops = operators.filter(opp => {
            let [op, index] = opp;
            if(op === buf) {
                candidate = index;
            }
            return op.startsWith(buf);
        });

        if(ops.length === 0) break;
        if(ops.length === 1) ambiguitySolved = true;

        if(ops.length === 1 && (candidate !== undefined)) break;
    } while(operatorChars.includes(P.peek(s)));

    if((P.peek(s) === undefined) || (candidate === undefined)) return { type: TOKEN_UNKNOWN, latex: buf };

    return {
        type: TOKEN_OP,
        latex: operatorsLatex[candidate]
    };
}

function parseToken(s) {
    P.skipWhitespace(s);
    let c = P.peek(s);
    if(!c) return undefined;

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
            seq.currentToken = token;
            return;
        }

        P.skipWhitespace(s);

        if(P.peek(s)) {
            go();
        }
        else {
            token.type = 0;
            token.input = rest;
            seq.currentToken = token;
        }
    }

    go();
    return list;
}

function mkEmptySequent() {
    return {
        tokens: [],
        currentToken: undefined
    };
}

function sequentInput(div, render) {
    div.addEventListener("input", e => {
        e.preventDefault();
        let data = e.data || e.dataTransfer.getData("text");
        if(!data) return;
        if(data.length === 0) return;

        let sequent = div.selectedSequent;

        // TODO: store cursor position instead, currentToken will be to the left

        if(!sequent.currentToken) {
            sequent.currentToken = {
                type: 0,
                latex: "",
                input: "",
            };
            sequent.tokens.push(sequent.currentToken);
        }

        sequent.currentToken.input += data;
        sequent.tokens = sequent.tokens.flatMap(t => t.type !== TOKEN_INPUT ? [t] : parseMany(P.mkStream(t.input), sequent));

        sequent.output = sequent.tokens.map(t => t.latex).join(" ");
        render(div);
    });
}

function mkSequentBlock() {
    let div = document.createElement("div");
    div.classList.add("inference");
    div.setAttribute("contenteditable", "true");

    div.sequent = mkEmptySequent();
    div.selectedSequent = div.sequent;

    function render(div) {
        if(!div.sequent.output) {
            div.innerText = String.raw`\(\class{sequent-blank}{AAAAAAAA}\)`
        }
        else {
            div.innerText = String.raw`\(${div.sequent.output}\)`;
        }
        MathJax.typeset();
    }

    sequentInput(div, render);

    canvas.append(div);
    mkDragElem(div, false);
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

    div.premises = [mkEmptySequent(), mkEmptySequent()];
    div.conclusion = mkEmptySequent();
    div.selectedSequent = div.conclusion;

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
        div.innerText = result;

        MathJax.typeset();

        div.premises.map((p, i) => {
            let divp = div.getElementsByClassName(`inference-premise-${i}`)[0];
            divp.onclick = () => {
                div.selectedSequent = div.premises[i];
            };
        });

        let divc = div.getElementsByClassName("inference-conclusion")[0];
        divc.onclick = () => {
            div.selectedSequent = div.conclusion;
        }
    }

    sequentInput(div, render);

    canvas.append(div);
    mkDragElem(div, false);

    setTimeout(() => {
        render(div);
    }, 100);
}

mkSequentInference();

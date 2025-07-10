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

function mkStreamT(tokens) {
    let index = 0;
    if(tokens.length > 0 && tokens[0].type == TOKEN_INITIAL) index = 1;
    return { tokens: tokens, index: index };
}

function peekT(s) {
    if(s.index >= s.tokens.length) return { type: TOKEN_EOF };
    return s.tokens[s.index];
}

function popT(s) {
    let token = peekT(s);
    if(token.type !== TOKEN_EOF) s.index += 1;
    return token;
}

// TODO: figure out error reporting

function parseExpression(s) {
    if(peekT(s).type === TOKEN_INITIAL) popT(s);
    let expr = _parseExpression(s);
    if(peekT(s).type !== TOKEN_EOF) return undefined;
    return expr;
}

function _parseExpression(s) {
    let expr = parseExpressionP(s, -9999, false);
    return expr;
}

function parseExpressionP(s, p, r) {
    let lhs = parseExpressionLeaf(s);

    while(true) {
        let binop = peekT(s);
        if(binop.type !== TOKEN_OP) return lhs;
        let op = operators[binop.op];
        if(!op.isBinop) return lhs;
        if((r && op.precedence < p) || (!r && op.precedence <= p)) return lhs;
        popT(s);

        let rhs = parseExpressionP(s, op.precedence, !op.isLeft);
        let lhsi = lhs;
        lhs = { type: EXPR_BINOP, lhs: lhsi, op: op, opT: binop, rhs: rhs };
    }

    return lhs;
}

function parseExpressionLeaf(s) {
    let expr = parseExpressionLeafInner(s);
    return expr;
}

function parseExpressionLeafInner(s) {
    let t = popT(s);

    if(t.type === TOKEN_LETTER) return t;
    if(t.type === TOKEN_GREEK) return t;

    if(t.type === TOKEN_LPAREN) {
        let expr = _parseExpression(s);

        if(peekT(s).type === TOKEN_RPAREN) {
            popT(s);
            return expr;
        }

        return undefined;
    }

    return undefined;
}

function matchExpression(ref, match) {
    if(ref.type === TOKEN_LETTER) {
        let val = {};
        val[ref.latex] = match;
        return val;
    }
    else if(ref.type === EXPR_BINOP) {
        if(match.type !== EXPR_BINOP) return undefined;
        if(ref.op.i !== match.op.i) return undefined;
        let lhs = matchExpression(ref.lhs, match.lhs);
        let rhs = matchExpression(ref.rhs, match.rhs);
        if(!lhs || !rhs) return undefined;

        for(let key in lhs) {
            if(key in rhs) return undefined;
            rhs[key] = lhs[key];
        }

        return rhs;
    }
}

function substExpression(ref, dict) {
    if(ref.type === TOKEN_LETTER) {
        let val = dict[ref.latex];
        if(!val) return { type: TOKEN_LETTER, latex: "???" };
        return val;
    }
    else if(ref.type === EXPR_BINOP) {
        let lhs = substExpression(ref.lhs, dict);
        let rhs = substExpression(ref.lhs, dict);
        return { type: EXPR_BINOP, lhs: lhs, op: ref.op, rhs: rhs };
    }
}

function unrollExpression(expr) {
    if(expr.type === TOKEN_LETTER) {
        return [expr];
    }
    else if(expr.type === EXPR_BINOP) {
        return unrollExpression(expr.lhs).concat([expr.opT], unrollExpression(expr.rhs));
    }
}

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
canvas.style["transform"] = `scale(${scale})`;
mkDragElem(canvas, true);
let inferenceRules = [];

let popup = undefined;
canvas.oncontextmenu = e => {
    e.preventDefault();

    let cm = document.createElement("div");
    cm.classList.add("context-menu");
    document.body.append(cm);

    // TODO: prevent going off-screen
    let pos = getClientMouse(e);
    let spawnPos = v_sub(pos, getTopLeft(canvas));
    setPos(cm, pos, 1);

    function createCMButton(text, onClick) {
        let cmButton = document.createElement("div");
        cmButton.classList.add("context-menu-item");
        cm.append(cmButton);
        let cmText = document.createElement("p");
        cmButton.append(cmText);
        cmText.innerText = text;
        cmButton.onclick = onClick;
    }

    createCMButton("Create Block", () => {
        let block = mkSequentBlock();
        setPos(block, spawnPos, scale);
    });

    createCMButton("Create Inference", () => {
        let inference = mkSequentInference();
        setPos(inference, spawnPos, scale);
    });

    createCMButton("Create Prooftree", () => {
        let tree = mkSequentProoftree();
        setPos(tree, spawnPos, scale);
    });

    setPopup(cm);
}

function killExistingPopup() {
    if(popup !== undefined) {
        popup.remove();
        popup = undefined;
    }
}

function setPopup(p) {
    killExistingPopup();
    popup = p;
    popup.lives = 2;
}

onmouseup = e => {
    setTimeout(() => {
        if(!popup) return;
        popup.lives -= 1;
        if(popup.lives <= 0) killExistingPopup();
    });
};

addEventListener("wheel", e => {
    killExistingPopup();
    let minScale = 0.1;
    let maxScale = 3;
    scale += -e.deltaY * 0.001;
    if(scale < minScale) scale = minScale;
    if(scale > maxScale) scale = maxScale;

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


let operatorChars = [ "!", "%", "^", "&", "*", "-", "+", "=", "/", "?", ":", "|", ",", ".", "<", ">", "_" ];

let operatorInputs = [
    [ "|-", 0 ],
    [ ",", 1 ],

    [ "|", 2 ],
    [ "+", 2 ],
    [ "&", 3 ],
    [ "*", 3 ],

    [ "!", 4 ],
    [ "->", 5 ],
    [ "!!", 6 ]
];

let operators = [
    {
        i: 0,
        isBinop: true,
        isLeft: true,
        precedence: 0,
        latex: "\\vdash"
    },
    {
        i: 1,
        isBinop: true,
        isLeft: true,
        precedence: 1,
        latex: ","
    },
    { 
        i: 2,
        isBinop: true,
        isLeft: true,
        precedence: 10,
        latex: "\\lor"
    },
    {
        i: 3,
        isBinop: true,
        isLeft: true,
        precedence: 20,
        latex: "\\land"
    },
    {
        i: 4,
        isBinop: false,
        isLeft: true,
        precedence: 20,
        latex: "\\lnot"
    },
    {
        i: 5,
        isBinop: true,
        isLeft: false,
        precedence: 30,
        latex: "\\to"
    },
    {
        i: 6,
        isBinop: false,
        isLeft: false,
        latex: "^\\perp"
    },
];

const EXPR_BINOP = 1001;

const TOKEN_INPUT = 0;
const TOKEN_LETTER = 1;
const TOKEN_GREEK = 2;
const TOKEN_OP = 3;
const TOKEN_LPAREN = 4;
const TOKEN_RPAREN = 5;

const TOKEN_UNKNOWN = 999;
const TOKEN_INITIAL = 1000;
const TOKEN_EOF = 1001;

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
        let ops = operatorInputs.filter(e => {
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
            op: rindex,
            latex: operators[rindex].latex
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

function parseMany(s, seq, isEditing) {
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
        else if(isEditing) {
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

function setCursor(seq, pos) {
    seq.cursor = pos;
    if(seq.cursor >= seq.tokens.length) seq.cursor = seq.tokens.length - 1;
    if(seq.cursor < 0) seq.cursor = 0;
}

function getCursor(seq) {
    return seq.tokens[seq.cursor];
}

function renderSequent(sequent, isEditing) {
    sequent.tokens = sequent.tokens.flatMap(t => t.type !== TOKEN_INPUT ? [t] : parseMany(P.mkStream(t.input), sequent, isEditing));

    if(!isEditing) {
        sequent.tokens = sequent.tokens.filter(t => t.type !== TOKEN_INPUT || t.input);
        setCursor(sequent, sequent.tokens.length);
    }

    let cursorLatex = isEditing ? "\\class{sequent-cursor}{}" : "";

    sequent.output = sequent.tokens.map(t => t.latex + (t === getCursor(sequent) ? cursorLatex : "")).join(" ");

    console.log("RENDER");
    console.log(sequent.tokens);
    sequent.expr = parseExpression(mkStreamT(sequent.tokens));
    console.log(sequent.expr);
}

function inputSequent(sequent, data) {
    if(getCursor(sequent).type !== TOKEN_INPUT) {
        sequent.tokens.splice(sequent.cursor + 1, 0, { type: TOKEN_INPUT, latex: "", input: "" });
        sequent.cursor += 1;
    }

    getCursor(sequent).input += data;
}

function editSequent(sequent, e) {
    if(e.key === "ArrowLeft") {
        setCursor(sequent, sequent.cursor - 1);
    }
    else if(e.key === "ArrowRight") {
        setCursor(sequent, sequent.cursor + 1);
    }
    else if(e.key === "Backspace") {
        if(sequent.cursor <= 0) return;
        let token = getCursor(sequent);
        if(token.type === TOKEN_INPUT && token.input.length > 1) {
            token.input = token.input.slice(0, token.input.length - 1);
        }
        else {
            sequent.tokens.splice(sequent.cursor, 1);
            sequent.cursor -= 1;
        }
    }
    else if(e.key === "Delete") {
        if(sequent.cursor >= sequent.tokens.length - 1) return;
        let token = sequent.tokens[sequent.cursor + 1];
        if(token.type === TOKEN_INPUT && token.input.length > 1) {
            token.input = token.input.slice(1, token.input.length);
        }
        else {
            sequent.tokens.splice(sequent.cursor + 1, 1);
        }
    }
}

function setupSequentInput(div, render) {
    function onInput(e) {
        e.preventDefault();
        let data = e.data || e.dataTransfer.getData("text");
        if(!data) return;
        if(data.length === 0) return;

        if(!div.selectedSequent) div.selectedSequent = div.defaultSelectedSequent;
        inputSequent(div.selectedSequent, data);
        renderSequent(div.selectedSequent, true);
        render(div);
    }

    function onKeyDown(e) {
        if(!div.selectedSequent) return;
        editSequent(div.selectedSequent, e);
        renderSequent(div.selectedSequent, true);
        render(div);
    }

    function onFocus(e) {
        div.classList.add("inference-focus");
        if(!div.selectedSequent) return;
        renderSequent(div.selectedSequent, true);
        render(div);
    }

    function onBlur(e) {
        div.classList.remove("inference-focus");
        if(!div.selectedSequent) return;
        renderSequent(div.selectedSequent, false);
        render(div);
        div.selectedSequent = undefined;
    }

    // NOTE: if beforeinput is not set it may behave weirdly,
    // but this is a duct tape solution tbh
    div.addEventListener("input", onInput);
    div.addEventListener("beforeinput", onInput);

    div.addEventListener("focus", onFocus);
    div.addEventListener("blur", onBlur);
    div.addEventListener("keydown", onKeyDown);
}

function mkSequentBlock() {
    let div = document.createElement("div");
    div.classList.add("inference");
    div.classList.add("inference-math");
    div.setAttribute("contenteditable", "true");

    div.sequent = mkEmptySequent();
    div.defaultSelectedSequent = div.sequent;

    function render(div) {
        if(!div.sequent.output) {
            div.innerText = String.raw`\(\class{sequent-blank}{${blankLong}}\)`
        }
        else {
            div.innerText = String.raw`\(${div.sequent.output}\)`;
        }
        MathJax.typeset([div]);
    }

    setupSequentInput(div, render);

    canvas.append(div);
    mkDragElem(div, false);

    render(div);

    return div;
}

function premises2latex(amount, label) {
    if(amount === 0) {
        return `\\AxiomC{}${label}\\UnaryInfC`;
    }
    else if(amount === 1) {
        return `${label}\\UnaryInfC`;
    }
    else if(amount === 2) {
        return `${label}\\BinaryInfC`;
    }
    else if(amount === 3) {
        return `${label}\\TrinaryInfC`;
    }
    else if(amount === 4) {
        return `${label}\\QuaternaryInfC`;
    }
    else if(amount === 5) {
        return `${label}\\QuinaryInfC`;
    }
    else {
        throw new Error("its joever");
    }
}

let blankLong = "AAAAAAAA";
let blankShort = "AA";

function mkSequentInference() {
    let div = document.createElement("div");
    div.classList.add("inference");
    div.setAttribute("contenteditable", "true");

    div.premises = [mkEmptySequent()];
    div.conclusion = mkEmptySequent();
    div.inferenceName = mkEmptySequent();
    div.defaultSelectedSequent = div.conclusion;

    let math = document.createElement("div");
    math.classList.add("inference-math");
    div.append(math);

    let slide = document.createElement("div");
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
            let latex = p.output || `\\class{sequent-blank}{${blankLong}}`;
            return `\\AxiomC{$\\class{inference-premise-${i}}{${latex}}$}`;
        }).join("\n");

        let inferenceNameLatex = div.inferenceName.output || `\\class{sequent-blank}{${blankShort}}`;
        let label = `\\RightLabel{$\\class{inference-name}{${inferenceNameLatex}}$}`

        let conclusionCommand = premises2latex(div.premises.length, label);
        let conclusionLatex = div.conclusion.output || `\\class{sequent-blank}{${blankLong}}`;

        let result = "\\(\\begin{prooftree}"
                   + premisesLatex
                   + `${conclusionCommand}{$\\class{inference-conclusion}{${conclusionLatex}}$}`
                   + "\\end{prooftree}\\)";
        math.innerText = result;

        MathJax.typeset([div]);

        div.premises.map((p, i) => {
            let divp = div.getElementsByClassName(`inference-premise-${i}`)[0];
            divp.onclick = () => {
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

        let divn = div.getElementsByClassName("inference-name")[0];
        divn.onclick = () => {
            div.blur();
            div.selectedSequent = div.inferenceName;
            div.focus();
        }
    }

    setupSequentInput(div, render);

    canvas.append(div);
    mkDragElem(div, false);

    render(div);
    inferenceRules.push(div);

    return div;
}

function replicate(n, f) {
    return Array.from({ length: n }, () => f());
}

function mkEmptyNode() {
    return { conclusion: mkEmptySequent(), premises: [], inferenceName: mkEmptySequent() };
}

function mkSequentProoftree() {
    let div = document.createElement("div");
    div.classList.add("inference");
    div.setAttribute("contenteditable", "true");

    // TODO: make this bidirectional

    div.rootNode = mkEmptyNode();
    div.defaultSelectedSequent = div.rootNode.conclusion;

    let math = document.createElement("div");
    math.classList.add("inference-math");
    div.append(math);

    function selectInference(e, node) {
        let picker = document.createElement("div");
        picker.classList.add("context-menu");
        document.body.append(picker);

        // TODO: prevent going off-screen
        let pos = getClientMouse(e);
        setPos(picker, pos, 1);

        function createPickerButton(inference) {
            let pickerButton = document.createElement("div");
            pickerButton.classList.add("context-menu-item");
            picker.append(pickerButton);

            let latex = inference.inferenceName.output || `\\class{sequent-blank}{${blankShort}}`;
            pickerButton.innerText = `\\(${latex}\\)`;
            pickerButton.onclick = e => {
                node.inferenceName.tokens = inference.inferenceName.tokens;
                renderSequent(node.inferenceName, false);

                node.premises = replicate(inference.premises.length, () => mkEmptyNode());

                console.log(inference.conclusion.expr);
                console.log(node.conclusion.expr);
                console.log(node.conclusion.tokens);

                let conclusion = inference.conclusion.expr;
                let match = matchExpression(conclusion, node.conclusion.expr);

                node.premises.map((p, i) => {
                    let expr = substExpression(inference.premises[i].expr, match);
                    p.conclusion.tokens = unrollExpression(expr);
                    renderSequent(p.conclusion, false);

                    console.log("GENERATED");
                    console.log(p.conclusion.tokens);
                    console.log(p.conclusion.expr);
                });

                render(div);
            };
        }

        inferenceRules.map(ir => {
            createPickerButton(ir);
        });

        MathJax.typeset([div]);
        setPopup(picker);
    }

    function renderOne(node, layer, events) {
        let premisesLatex = "";
        node.premises.map((p, i) => {
            premisesLatex += renderOne(p, layer + "_" + i, events);
        });

        function addEvent(c, e) {
            events.push({ c: c, e: e });
        }

        let labelClass = `inference-name-${layer}`;
        let inferenceNameLatex = node.inferenceName.output || `\\class{sequent-blank}{${blankShort}}`;
        let label = `\\RightLabel{$\\class{${labelClass}}{${inferenceNameLatex}}$}`;
        addEvent(labelClass, (e, o) => {
            selectInference(e, node);
        });

        let conclusionClass = `inference-conclusion-${layer}`;
        let conclusionCommand = premises2latex(node.premises.length, label);
        let conclusionLatex = node.conclusion.output || `\\class{sequent-blank}{${blankLong}}`;

        let result = premisesLatex
                   + `${conclusionCommand}{$\\class{${conclusionClass}}{${conclusionLatex}}$}`;
        return result;
    }

    function render(div) {
        let events = [];
        let result = "\\(\\begin{prooftree}"
                   + renderOne(div.rootNode, "0", events)
                   + "\\end{prooftree}\\)";
        math.innerText = result;

        MathJax.typeset([div]);

        events.map(e => {
            let o = div.getElementsByClassName(e.c)[0];
            o.onclick = x => e.e(x, o);
        });

        let o = div.getElementsByClassName("inference-conclusion-0")[0];
        o.onclick = e => {
            div.blur();
            div.selectedSequent = div.rootNode.conclusion;
            div.focus();
        }
    }

    setupSequentInput(div, render);

    canvas.append(div);
    mkDragElem(div, false);

    render(div);

    return div;
}

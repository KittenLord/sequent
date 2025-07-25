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
    while(s.index < s.tokens.length && s.tokens[s.index].type === TOKEN_IGNORE) {
        s.index += 1;
    }

    if(s.index >= s.tokens.length) return { type: TOKEN_EOF };
    return s.tokens[s.index];
}

function popT(s) {
    let token = peekT(s);
    if(token.type !== TOKEN_EOF) s.index += 1;
    return token;
}

function isTokenOp(token, opIndex) {
    if(token.type !== TOKEN_OP) return false;
    if(token.op !== opIndex) return false;
    return true;
} 

// TODO: figure out error reporting

function mkExprBinop(opToken, lhs, rhs) {
    return { type: EXPR_BINOP, lhs: lhs, op: operators[opToken.op], opT: opToken, rhs: rhs };
}

function mkExprListop(op, list) {
    return { type: EXPR_LISTOP, op: operators[op], opT: mkTokenOp(op), list: list };
}

function mkTokenOp(index) {
    return { type: TOKEN_OP, op: index, latex: operators[index].latex };
}

function parseExpressionSequent(s) {
    let lhs = { type: EXPR_EMPTY };
    let rhs = { type: EXPR_EMPTY };

    if(peekT(s).type === TOKEN_EOF) return undefined;

    if(!isTokenOp(peekT(s), OP_TURNSTILE)) {
        lhs = parseExpressionSequentSide(s);
        if(!lhs) return undefined;
    }

    if(!isTokenOp(peekT(s), OP_TURNSTILE)) return undefined;
    popT(s);

    if(peekT(s).type !== TOKEN_EOF) {
        rhs = parseExpressionSequentSide(s);
        if(!rhs) return undefined;
    }

    if(peekT(s).type !== TOKEN_EOF) return undefined;

    return mkExprBinop(mkTokenOp(OP_TURNSTILE), lhs, rhs);
}

function parseExpressionSequentSide(s) {
    let list = [];
    while(true) {
        let expr = parseExpression(s, true, false);
        if(!expr) return undefined;

        list.push(expr);

        if(!isTokenOp(peekT(s), OP_COMMA)) break;
        popT(s);
    }

    return mkExprListop(OP_COMMA, list);
}

function parseExpression(s, allowGreekLetters, seal) {
    if(peekT(s).type === TOKEN_INITIAL) popT(s);
    let expr = _parseExpression(s, allowGreekLetters);
    if(seal && peekT(s).type !== TOKEN_EOF) return undefined;
    return expr;
}

function _parseExpression(s, allowGreekLetters) {
    let expr = parseExpressionP(s, -9999, false, allowGreekLetters);
    return expr;
}

function parseExpressionP(s, p, r, allowGreekLetters) {
    let [lhs, hadGreekLetters] = parseExpressionLeaf(s, allowGreekLetters);
    if(!lhs) return undefined;

    while(true) {
        let binop = peekT(s);
        if(binop.type !== TOKEN_OP) return lhs;
        let op = operators[binop.op];

        if(op.index === OP_COMMA || op.index === OP_TURNSTILE) return lhs;
        if(!op.isBinop) return lhs;

        // NOTE: can't use binary ops with lists
        if(hadGreekLetters) return undefined;

        if((r && op.precedence < p) || (!r && op.precedence <= p)) return lhs;
        popT(s);

        let rhs = parseExpressionP(s, op.precedence, !op.isLeft);
        if(!rhs) return undefined;

        lhs = mkExprBinop(binop, lhs, rhs);
    }

    return lhs;
}

function parseExpressionLeaf(s, allowGreekLetters) {
    let expr = parseExpressionLeafInner(s, allowGreekLetters);
    let hadGreekLetters = expr?.type === TOKEN_GREEK;

    // TODO: parse unary operators

    return [expr, hadGreekLetters];
}

function parseExpressionLeafInner(s, allowGreekLetters) {
    let t = popT(s);

    if(t.type === TOKEN_LETTER) return t;

    if(t.type === TOKEN_GREEK) {
        if(!allowGreekLetters) return undefined;
        return t;
    }

    if(t.type === TOKEN_LPAREN) {
        let expr = _parseExpression(s, allowGreekLetters);

        if(peekT(s).type === TOKEN_RPAREN) {
            popT(s);
            return expr;
        }

        return undefined;
    }

    return undefined;
}

function combineMatches(a, b, allowDuplicate) {
    if(!a || !b) return undefined;
    let x = {};

    for(let k in a) { x[k] = a[k]; }

    for(let k in b) {
        // TODO: we might want to check for equality
        if(!allowDuplicate && k in x) {
            return undefined;
        }
        x[k] = b[k];
    }

    return x;
}

function exprEqual(a, b) {
    if(a.type !== b.type) return false;
    let t = a.type;

    if(t === TOKEN_LETTER || t === TOKEN_GREEK) {
        return a.latex === b.latex;
    }
    else if(t === EXPR_BINOP) {
        return exprEqual(a.lhs, b.lhs) && a.op.index === b.op.index && exprEqual(a.rhs, b.rhs);
    }
    else if(t === EXPR_LISTOP) {
        throw new Error("we won't be comparing this"); 
    }
}

function enumerateSequentExpr(match, expr, matchShared) {
    if(expr.type !== EXPR_BINOP || expr.op.index !== OP_TURNSTILE) return;
    if(expr.lhs.type !== EXPR_LISTOP || expr.rhs.type !== EXPR_LISTOP) return;

    function mapMatches(e) {
        let same = match.find(a => exprEqual(e, a.expr));
        if(same === undefined) {
            same = { expr: e, match: matchShared.id++ }
            match.push(same);
        }
        e.matchClass = same.match;
    }

    expr.lhs.list.map(mapMatches);
    expr.rhs.list.map(mapMatches);

    return match;
}

function enumerateInference(inference) {
    if(inference.conclusion.expr === undefined || inference.premises.some(p => p.expr === undefined))
        return undefined;

    let matchShared = { id: 0 };
    let match = [];

    enumerateSequentExpr(match, inference.conclusion.expr, matchShared);
    inference.premises.map(p => {
        enumerateSequentExpr(match, p.expr, matchShared);
    });

    return match;
}

function exprHasGreek(expr) {
    if(expr.type === TOKEN_LETTER) return false;
    if(expr.type === TOKEN_GREEK) return true;
    if(expr.type === EXPR_BINOP) return exprHasGreek(expr.lhs) || exprHasGreek(expr.rhs);
    if(expr.type === EXPR_LISTOP) return expr.list.some(e => exprHasGreek(e));
    return undefined;
}

function matchAssignDefaultEnumeration(ref, match) {
    // Matched list does not have enough elements
    let exprsInRef = ref.list.filter(e => !exprHasGreek(e)).length;
    if(exprsInRef > match.list.length) return undefined;

    // Matched list has too many elements, and reference list does not have a list expression
    if(exprsInRef < match.list.length && !ref.list.some(e => exprHasGreek(e))) return undefined;

    ref.list.map(elem => {
        elem.matchLength = 1;
    });

    let sum = ref.list.reduce((sum, elem) => sum + elem.matchLength, 0);

    if(sum !== match.list.length) {
        let increment = Math.sign(match.list.length - sum);
        let times = Math.abs(match.list.length - sum);
        let list = ref.list.filter(e => exprHasGreek(e));

        for(let i = 0; i < times; i++) {
            list[i % list.length].matchLength += increment;
        }
    }

    let skip = 0;
    let matches = ref.list.map(e => {
        let list = match.list.slice(skip, skip + e.matchLength);
        skip += e.matchLength;
        list.map(l => {
            l.matchClass = e.matchClass;
            l.matchExpr = e;
        });
    });
}

function matchExpression(ref, match) {
    if(ref.type === TOKEN_LETTER) {
        let val = {};
        // TODO: use some id instead of latex
        val[ref.latex] = match;
        return val;
    }
    else if(ref.type === EXPR_BINOP) {
        if(match.type !== EXPR_BINOP) return undefined;
        if(ref.op.index !== match.op.index) return undefined;
        let lhs = matchExpression(ref.lhs, match.lhs);
        let rhs = matchExpression(ref.rhs, match.rhs);

        return combineMatches(lhs, rhs, false);
    }
    else if(ref.type === EXPR_LISTOP) {
        if(match.type !== EXPR_LISTOP) return undefined;

        if(match.list.length > 0 && match.list[0].matchExpr === undefined) {
            matchAssignDefaultEnumeration(ref, match);
        }

        // TODO: validate matchExpr/matchClass

        let singleExprs = match.list.filter(e => !exprHasGreek(e.matchExpr));
        let greekExprs = match.list.filter(e => exprHasGreek(e.matchExpr));

        let sm = singleExprs.reduce((total, m) => {
            return combineMatches(total, matchExpression(m.matchExpr, m));
        }, {});

        let gm = {};
        greekExprs.map(e => {
            // TODO: This only works for standalone greek letters without unary ops
            let key = e.matchExpr.latex;
            if(!gm[key]) gm[key] = mkExprListop(OP_COMMA, []);
            gm[key].list.push(e);
        });

        console.log(singleExprs);
        console.log(greekExprs);

        return combineMatches(sm, gm);
    }
}

function substExpression(ref, dict) {
    if(ref.type === TOKEN_LETTER || ref.type === TOKEN_GREEK) {
        let val = dict[ref.latex];
        if(!val) return { type: ref.type, latex: "???" };
        return val;
    }
    else if(ref.type === EXPR_BINOP) {
        let lhs = substExpression(ref.lhs, dict);
        let rhs = substExpression(ref.rhs, dict);
        return mkExprBinop(ref.opT, lhs, rhs);
    }
    else if(ref.type === EXPR_LISTOP) {
        let newList = mkExprListop(ref.op.index, ref.list);

        newList.list = newList.list.flatMap(elem => {
            let subst = substExpression(elem, dict);
            if(subst.type === EXPR_LISTOP) return subst.list;
            return [subst];
        });

        return newList;
    }
}

function _unrollExpressionRaw(expr, precedence, opIsRight, isRightSide) {
    if(expr.type === TOKEN_LETTER || expr.type === TOKEN_GREEK) {
        return [expr];
    }
    else if(expr.type === EXPR_BINOP) {
        let op = expr.op;

        let lhs = _unrollExpression(expr.lhs, op.precedence, !op.isLeft, false);
        let rhs = _unrollExpression(expr.rhs, op.precedence, !op.isLeft, true);
        let result = [ ...lhs, expr.opT, ...rhs ];

        // TODO: make sure somewhere down the line that this actually fucking works
        if(
            false
            || (opIsRight && isRightSide && op.precedence < precedence)
            || (opIsRight && !isRightSide && op.precedence <= precedence)
            || (!opIsRight && isRightSide && op.precedence <= precedence)
            || (!opIsRight && !isRightSide && op.precedence < precedence)
        )
        {
            result = [ mkTokenLPAREN(), ...result, mkTokenRPAREN() ];
        }

        return result;
    }
    else if(expr.type === EXPR_LISTOP) {
        return expr.list.flatMap((e, i) => {
            let list = _unrollExpression(e, expr.op.precedence, !expr.op.isLeft, false);
            if(i < expr.list.length - 1) list.push(expr.opT);
            return list;
        });
    }
}

function _unrollExpression(expr, precedence, opIsRight, isRightSide) {
    let u = _unrollExpressionRaw(expr, precedence, opIsRight, isRightSide);
    if(expr.matchClass !== undefined) {
        u = [ { type: TOKEN_IGNORE, latex: `\\class{inference-match-${expr.matchClass}}{` }, ...u, { type: TOKEN_IGNORE, latex: "}" } ]
    }
    return u;
}

function unrollExpression(expr) {
    return _unrollExpression(expr, -999, false, false);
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

function screenToCanvas(xy) {
    let c = getTopLeft(canvas);
    return v_scale(v_sub(xy, c), 1 / scale);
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

const OP_TURNSTILE = 0;
const OP_COMMA = 1;
let operators = [
    {
        index: OP_TURNSTILE,
        isBinop: true,
        isLeft: true,
        precedence: 0,
        latex: "\\vdash"
    },
    {
        index: OP_COMMA,
        isBinop: true,
        isLeft: true,
        precedence: 1,
        latex: ","
    },
    { 
        index: 2,
        isBinop: true,
        isLeft: true,
        precedence: 10,
        latex: "\\lor"
    },
    {
        index: 3,
        isBinop: true,
        isLeft: true,
        precedence: 20,
        latex: "\\land"
    },
    {
        index: 4,
        isBinop: false,
        isLeft: true,
        precedence: 20,
        latex: "\\lnot"
    },
    {
        index: 5,
        isBinop: true,
        isLeft: false,
        precedence: 30,
        latex: "\\to"
    },
    {
        index: 6,
        isBinop: false,
        isLeft: false,
        latex: "^\\perp"
    },
];

const EXPR_BINOP = 2001;
const EXPR_EMPTY = 2002;

// NOTE: the only instance of this is comma (for now and hopefully forever)
const EXPR_LISTOP = 2004;

const TOKEN_INPUT = 0;
const TOKEN_LETTER = 1;
const TOKEN_GREEK = 2;
const TOKEN_OP = 3;
const TOKEN_LPAREN = 4;
const TOKEN_RPAREN = 5;

const TOKEN_UNKNOWN = 999;
const TOKEN_INITIAL = 1000;
const TOKEN_EOF = 1001;
const TOKEN_IGNORE = 1002;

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
        return mkTokenOp(rindex);
    }

    // TODO: if not found, should parse the longest sequence of operator chars

    return {
        type: TOKEN_UNKNOWN,
        latex: buffer
    };
}

function mkTokenLPAREN() {
    return {
        type: TOKEN_LPAREN,
        latex: "("
    }
}

function mkTokenRPAREN() {
    return {
        type: TOKEN_RPAREN,
        latex: ")"
    }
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
        return mkTokenLPAREN();
    }

    if(c === ")") {
        P.pop(s);
        return mkTokenRPAREN();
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

const cursorLatex = "\\class{sequent-cursor}{}";

function renderToken(token, cursor) {
    let result = token.latex + (cursor ? cursorLatex : "");
    return result;
}

function renderSequent(sequent, isEditing) {
    sequent.tokens = sequent.tokens.flatMap(t => t.type !== TOKEN_INPUT ? [t] : parseMany(P.mkStream(t.input), sequent, isEditing));

    if(!isEditing) {
        sequent.tokens = sequent.tokens.filter(t => t.type !== TOKEN_INPUT || t.input);
        setCursor(sequent, sequent.tokens.length);
    }

    if(sequent.locked) {
        sequent.tokens = unrollExpression(sequent.expr);
    }
    else {
        sequent.expr = parseExpressionSequent(mkStreamT(sequent.tokens));
    }

    sequent.output = sequent.tokens.map(t => renderToken(t, !sequent.locked && isEditing && t === getCursor(sequent))).join(" ");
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
        let data = e.data || e.dataTransfer?.getData("text");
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

        let enumeration = enumerateInference(div);
        div.enumeration = enumeration;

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

    div.inferenceConfig = undefined;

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
                node.inference = inference;
                renderSequent(node.inferenceName, false);

                node.premises = replicate(inference.premises.length, () => mkEmptyNode());

                let match = matchExpression(inference.conclusion.expr, node.conclusion.expr);
                node.conclusion.locked = true;
                renderSequent(node.conclusion, false);

                // TODO: error if match is undefined

                node.premises.map((p, i) => {
                    let expr = substExpression(inference.premises[i].expr, match);
                    p.conclusion.tokens = unrollExpression(expr);
                    renderSequent(p.conclusion, false);
                });

                render(div);
            };
        }

        inferenceRules.map(ir => {
            createPickerButton(ir);
        });

        MathJax.typeset([picker]);
        setPopup(picker);
    }

    function renderOne(node, layer, events) {
        let premisesLatex = "";
        node.premises.map((p, i) => {
            premisesLatex += renderOne(p, layer + "_" + i, events);
        });

        function addEvent(c, side, e) {
            events.push({ c: c, e: e, side: side });
        }

        let labelClass = `inference-name-${layer}`;
        let inferenceNameLatex = node.inferenceName.output || `\\class{sequent-blank}{${blankShort}}`;
        let label = `\\RightLabel{$\\class{${labelClass}}{${inferenceNameLatex}}$}`;

        addEvent(labelClass, true, (e, o) => {
            selectInference(e, node);
        });

        addEvent(labelClass, false, (e, o) => {
            e.preventDefault();
            e.stopPropagation();


            div.inferenceConfig?.remove();

            // TODO: i don't think this check is enough actually
            if(!node.inference) return;

            let inferenceConfig = document.createElement("div");
            div.inferenceConfig = inferenceConfig;
            inferenceConfig.classList.add("inference");
            inferenceConfig.classList.add("inference-math");
            canvas.append(inferenceConfig);

            

            let premisesLatex = node.inference.premises.map((p, i) => {
                p.tokens = unrollExpression(p.expr);
                renderSequent(p, false);
                let latex = p.output || `\\class{sequent-blank}{${blankLong}}`;
                return `\\AxiomC{$\\class{inference-premise-${i}}{${latex}}$}`;
            }).join("\n");

            node.inference.conclusion.tokens = unrollExpression(node.inference.conclusion.expr);
            renderSequent(node.inference.conclusion, false);
            let conclusionCommand = premises2latex(node.inference.premises.length, "");
            let conclusionLatex = node.inference.conclusion.output || `\\class{sequent-blank}{${blankLong}}`;

            let result = "\\(\\begin{prooftree}"
                       + premisesLatex
                       + `${conclusionCommand}{$\\class{inference-conclusion}{${conclusionLatex}}$}`
                       + "\\end{prooftree}\\)";
            inferenceConfig.innerText = result;



            MathJax.typeset([inferenceConfig]);

            let tlref = getTopLeft(o);
            let brref = getBottomRight(o);

            let tldst = getTopLeft(inferenceConfig);
            let brdst = getBottomRight(inferenceConfig);

            let ty = tldst.y + ((tlref.y + brref.y) - (tldst.y + brdst.y)) / 2;
            let tx = getBottomRight(div).x + (10 * scale);

            setPos(inferenceConfig, screenToCanvas(xy(tx, ty)), 1);

            render(div);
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
            if(e.side) {
                o.onclick = x => e.e(x, o);
            }
            else {
                o.oncontextmenu = x => e.e(x, o);
            }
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

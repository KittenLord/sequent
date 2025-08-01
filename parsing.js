export function peek(stream) {
    if(stream.index < stream.data.length) return stream.data[stream.index];
    return undefined;
}

export function pop(stream) {
    let c = peek(stream);
    if(c) {
        stream.index += 1;
        stream.col += 1;
        if(c == '\n') stream.col = 0;
    }
    return c;
}

export function rest(stream) {
    return stream.data.substring(stream.index);
} 

export function mkStream(text) {
    let stream = { data: text, index: 0, col: 0 };
    return stream;
}

export function streamUnpush(s, text) {
    s.index -= text.length;
    s.col -= text.length;
}

export function isWS(c) {
    return c == ' ' || c == '\n' || c == '\t' || c == '\r';
}

export function isNonPlain(c) {
    return c == '_' || c == '*'// || c == '~' || c == '`' || c == '@';
}

export function skipWhitespace(s) {
    let c;
    while(c = peek(s)) {
        if(!c) return s.col;
        if(c != ' ' && c != '\n' && c != '\t') return s.col;
        pop(s);
    }
}


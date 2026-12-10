// src/action.ts
import { appendFileSync } from "node:fs";

// src/run.ts
import { parseArgs } from "node:util";

// src/check.ts
import { existsSync, lstatSync, readFileSync, realpathSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";

// node_modules/jsonc-parser/lib/esm/impl/scanner.js
function createScanner(text, ignoreTrivia = false) {
  const len = text.length;
  let pos = 0, value = "", tokenOffset = 0, token = 16, lineNumber = 0, lineStartOffset = 0, tokenLineStartOffset = 0, prevTokenLineStartOffset = 0, scanError = 0;
  function scanHexDigits(count, exact) {
    let digits = 0;
    let value2 = 0;
    while (digits < count || !exact) {
      let ch = text.charCodeAt(pos);
      if (ch >= 48 && ch <= 57) {
        value2 = value2 * 16 + ch - 48;
      } else if (ch >= 65 && ch <= 70) {
        value2 = value2 * 16 + ch - 65 + 10;
      } else if (ch >= 97 && ch <= 102) {
        value2 = value2 * 16 + ch - 97 + 10;
      } else {
        break;
      }
      pos++;
      digits++;
    }
    if (digits < count) {
      value2 = -1;
    }
    return value2;
  }
  function setPosition(newPosition) {
    pos = newPosition;
    value = "";
    tokenOffset = 0;
    token = 16;
    scanError = 0;
  }
  function scanNumber() {
    let start = pos;
    if (text.charCodeAt(pos) === 48) {
      pos++;
    } else {
      pos++;
      while (pos < text.length && isDigit(text.charCodeAt(pos))) {
        pos++;
      }
    }
    if (pos < text.length && text.charCodeAt(pos) === 46) {
      pos++;
      if (pos < text.length && isDigit(text.charCodeAt(pos))) {
        pos++;
        while (pos < text.length && isDigit(text.charCodeAt(pos))) {
          pos++;
        }
      } else {
        scanError = 3;
        return text.substring(start, pos);
      }
    }
    let end = pos;
    if (pos < text.length && (text.charCodeAt(pos) === 69 || text.charCodeAt(pos) === 101)) {
      pos++;
      if (pos < text.length && text.charCodeAt(pos) === 43 || text.charCodeAt(pos) === 45) {
        pos++;
      }
      if (pos < text.length && isDigit(text.charCodeAt(pos))) {
        pos++;
        while (pos < text.length && isDigit(text.charCodeAt(pos))) {
          pos++;
        }
        end = pos;
      } else {
        scanError = 3;
      }
    }
    return text.substring(start, end);
  }
  function scanString() {
    let result = "", start = pos;
    while (true) {
      if (pos >= len) {
        result += text.substring(start, pos);
        scanError = 2;
        break;
      }
      const ch = text.charCodeAt(pos);
      if (ch === 34) {
        result += text.substring(start, pos);
        pos++;
        break;
      }
      if (ch === 92) {
        result += text.substring(start, pos);
        pos++;
        if (pos >= len) {
          scanError = 2;
          break;
        }
        const ch2 = text.charCodeAt(pos++);
        switch (ch2) {
          case 34:
            result += '"';
            break;
          case 92:
            result += "\\";
            break;
          case 47:
            result += "/";
            break;
          case 98:
            result += "\b";
            break;
          case 102:
            result += "\f";
            break;
          case 110:
            result += "\n";
            break;
          case 114:
            result += "\r";
            break;
          case 116:
            result += "	";
            break;
          case 117:
            const ch3 = scanHexDigits(4, true);
            if (ch3 >= 0) {
              result += String.fromCharCode(ch3);
            } else {
              scanError = 4;
            }
            break;
          default:
            scanError = 5;
        }
        start = pos;
        continue;
      }
      if (ch >= 0 && ch <= 31) {
        if (isLineBreak(ch)) {
          result += text.substring(start, pos);
          scanError = 2;
          break;
        } else {
          scanError = 6;
        }
      }
      pos++;
    }
    return result;
  }
  function scanNext() {
    value = "";
    scanError = 0;
    tokenOffset = pos;
    lineStartOffset = lineNumber;
    prevTokenLineStartOffset = tokenLineStartOffset;
    if (pos >= len) {
      tokenOffset = len;
      return token = 17;
    }
    let code = text.charCodeAt(pos);
    if (isWhiteSpace(code)) {
      do {
        pos++;
        value += String.fromCharCode(code);
        code = text.charCodeAt(pos);
      } while (isWhiteSpace(code));
      return token = 15;
    }
    if (isLineBreak(code)) {
      pos++;
      value += String.fromCharCode(code);
      if (code === 13 && text.charCodeAt(pos) === 10) {
        pos++;
        value += "\n";
      }
      lineNumber++;
      tokenLineStartOffset = pos;
      return token = 14;
    }
    switch (code) {
      // tokens: []{}:,
      case 123:
        pos++;
        return token = 1;
      case 125:
        pos++;
        return token = 2;
      case 91:
        pos++;
        return token = 3;
      case 93:
        pos++;
        return token = 4;
      case 58:
        pos++;
        return token = 6;
      case 44:
        pos++;
        return token = 5;
      // strings
      case 34:
        pos++;
        value = scanString();
        return token = 10;
      // comments
      case 47:
        const start = pos - 1;
        if (text.charCodeAt(pos + 1) === 47) {
          pos += 2;
          while (pos < len) {
            if (isLineBreak(text.charCodeAt(pos))) {
              break;
            }
            pos++;
          }
          value = text.substring(start, pos);
          return token = 12;
        }
        if (text.charCodeAt(pos + 1) === 42) {
          pos += 2;
          const safeLength = len - 1;
          let commentClosed = false;
          while (pos < safeLength) {
            const ch = text.charCodeAt(pos);
            if (ch === 42 && text.charCodeAt(pos + 1) === 47) {
              pos += 2;
              commentClosed = true;
              break;
            }
            pos++;
            if (isLineBreak(ch)) {
              if (ch === 13 && text.charCodeAt(pos) === 10) {
                pos++;
              }
              lineNumber++;
              tokenLineStartOffset = pos;
            }
          }
          if (!commentClosed) {
            pos++;
            scanError = 1;
          }
          value = text.substring(start, pos);
          return token = 13;
        }
        value += String.fromCharCode(code);
        pos++;
        return token = 16;
      // numbers
      case 45:
        value += String.fromCharCode(code);
        pos++;
        if (pos === len || !isDigit(text.charCodeAt(pos))) {
          return token = 16;
        }
      // found a minus, followed by a number so
      // we fall through to proceed with scanning
      // numbers
      case 48:
      case 49:
      case 50:
      case 51:
      case 52:
      case 53:
      case 54:
      case 55:
      case 56:
      case 57:
        value += scanNumber();
        return token = 11;
      // literals and unknown symbols
      default:
        while (pos < len && isUnknownContentCharacter(code)) {
          pos++;
          code = text.charCodeAt(pos);
        }
        if (tokenOffset !== pos) {
          value = text.substring(tokenOffset, pos);
          switch (value) {
            case "true":
              return token = 8;
            case "false":
              return token = 9;
            case "null":
              return token = 7;
          }
          return token = 16;
        }
        value += String.fromCharCode(code);
        pos++;
        return token = 16;
    }
  }
  function isUnknownContentCharacter(code) {
    if (isWhiteSpace(code) || isLineBreak(code)) {
      return false;
    }
    switch (code) {
      case 125:
      case 93:
      case 123:
      case 91:
      case 34:
      case 58:
      case 44:
      case 47:
        return false;
    }
    return true;
  }
  function scanNextNonTrivia() {
    let result;
    do {
      result = scanNext();
    } while (result >= 12 && result <= 15);
    return result;
  }
  return {
    setPosition,
    getPosition: () => pos,
    scan: ignoreTrivia ? scanNextNonTrivia : scanNext,
    getToken: () => token,
    getTokenValue: () => value,
    getTokenOffset: () => tokenOffset,
    getTokenLength: () => pos - tokenOffset,
    getTokenStartLine: () => lineStartOffset,
    getTokenStartCharacter: () => tokenOffset - prevTokenLineStartOffset,
    getTokenError: () => scanError
  };
}
function isWhiteSpace(ch) {
  return ch === 32 || ch === 9;
}
function isLineBreak(ch) {
  return ch === 10 || ch === 13;
}
function isDigit(ch) {
  return ch >= 48 && ch <= 57;
}
var CharacterCodes;
(function(CharacterCodes2) {
  CharacterCodes2[CharacterCodes2["lineFeed"] = 10] = "lineFeed";
  CharacterCodes2[CharacterCodes2["carriageReturn"] = 13] = "carriageReturn";
  CharacterCodes2[CharacterCodes2["space"] = 32] = "space";
  CharacterCodes2[CharacterCodes2["_0"] = 48] = "_0";
  CharacterCodes2[CharacterCodes2["_1"] = 49] = "_1";
  CharacterCodes2[CharacterCodes2["_2"] = 50] = "_2";
  CharacterCodes2[CharacterCodes2["_3"] = 51] = "_3";
  CharacterCodes2[CharacterCodes2["_4"] = 52] = "_4";
  CharacterCodes2[CharacterCodes2["_5"] = 53] = "_5";
  CharacterCodes2[CharacterCodes2["_6"] = 54] = "_6";
  CharacterCodes2[CharacterCodes2["_7"] = 55] = "_7";
  CharacterCodes2[CharacterCodes2["_8"] = 56] = "_8";
  CharacterCodes2[CharacterCodes2["_9"] = 57] = "_9";
  CharacterCodes2[CharacterCodes2["a"] = 97] = "a";
  CharacterCodes2[CharacterCodes2["b"] = 98] = "b";
  CharacterCodes2[CharacterCodes2["c"] = 99] = "c";
  CharacterCodes2[CharacterCodes2["d"] = 100] = "d";
  CharacterCodes2[CharacterCodes2["e"] = 101] = "e";
  CharacterCodes2[CharacterCodes2["f"] = 102] = "f";
  CharacterCodes2[CharacterCodes2["g"] = 103] = "g";
  CharacterCodes2[CharacterCodes2["h"] = 104] = "h";
  CharacterCodes2[CharacterCodes2["i"] = 105] = "i";
  CharacterCodes2[CharacterCodes2["j"] = 106] = "j";
  CharacterCodes2[CharacterCodes2["k"] = 107] = "k";
  CharacterCodes2[CharacterCodes2["l"] = 108] = "l";
  CharacterCodes2[CharacterCodes2["m"] = 109] = "m";
  CharacterCodes2[CharacterCodes2["n"] = 110] = "n";
  CharacterCodes2[CharacterCodes2["o"] = 111] = "o";
  CharacterCodes2[CharacterCodes2["p"] = 112] = "p";
  CharacterCodes2[CharacterCodes2["q"] = 113] = "q";
  CharacterCodes2[CharacterCodes2["r"] = 114] = "r";
  CharacterCodes2[CharacterCodes2["s"] = 115] = "s";
  CharacterCodes2[CharacterCodes2["t"] = 116] = "t";
  CharacterCodes2[CharacterCodes2["u"] = 117] = "u";
  CharacterCodes2[CharacterCodes2["v"] = 118] = "v";
  CharacterCodes2[CharacterCodes2["w"] = 119] = "w";
  CharacterCodes2[CharacterCodes2["x"] = 120] = "x";
  CharacterCodes2[CharacterCodes2["y"] = 121] = "y";
  CharacterCodes2[CharacterCodes2["z"] = 122] = "z";
  CharacterCodes2[CharacterCodes2["A"] = 65] = "A";
  CharacterCodes2[CharacterCodes2["B"] = 66] = "B";
  CharacterCodes2[CharacterCodes2["C"] = 67] = "C";
  CharacterCodes2[CharacterCodes2["D"] = 68] = "D";
  CharacterCodes2[CharacterCodes2["E"] = 69] = "E";
  CharacterCodes2[CharacterCodes2["F"] = 70] = "F";
  CharacterCodes2[CharacterCodes2["G"] = 71] = "G";
  CharacterCodes2[CharacterCodes2["H"] = 72] = "H";
  CharacterCodes2[CharacterCodes2["I"] = 73] = "I";
  CharacterCodes2[CharacterCodes2["J"] = 74] = "J";
  CharacterCodes2[CharacterCodes2["K"] = 75] = "K";
  CharacterCodes2[CharacterCodes2["L"] = 76] = "L";
  CharacterCodes2[CharacterCodes2["M"] = 77] = "M";
  CharacterCodes2[CharacterCodes2["N"] = 78] = "N";
  CharacterCodes2[CharacterCodes2["O"] = 79] = "O";
  CharacterCodes2[CharacterCodes2["P"] = 80] = "P";
  CharacterCodes2[CharacterCodes2["Q"] = 81] = "Q";
  CharacterCodes2[CharacterCodes2["R"] = 82] = "R";
  CharacterCodes2[CharacterCodes2["S"] = 83] = "S";
  CharacterCodes2[CharacterCodes2["T"] = 84] = "T";
  CharacterCodes2[CharacterCodes2["U"] = 85] = "U";
  CharacterCodes2[CharacterCodes2["V"] = 86] = "V";
  CharacterCodes2[CharacterCodes2["W"] = 87] = "W";
  CharacterCodes2[CharacterCodes2["X"] = 88] = "X";
  CharacterCodes2[CharacterCodes2["Y"] = 89] = "Y";
  CharacterCodes2[CharacterCodes2["Z"] = 90] = "Z";
  CharacterCodes2[CharacterCodes2["asterisk"] = 42] = "asterisk";
  CharacterCodes2[CharacterCodes2["backslash"] = 92] = "backslash";
  CharacterCodes2[CharacterCodes2["closeBrace"] = 125] = "closeBrace";
  CharacterCodes2[CharacterCodes2["closeBracket"] = 93] = "closeBracket";
  CharacterCodes2[CharacterCodes2["colon"] = 58] = "colon";
  CharacterCodes2[CharacterCodes2["comma"] = 44] = "comma";
  CharacterCodes2[CharacterCodes2["dot"] = 46] = "dot";
  CharacterCodes2[CharacterCodes2["doubleQuote"] = 34] = "doubleQuote";
  CharacterCodes2[CharacterCodes2["minus"] = 45] = "minus";
  CharacterCodes2[CharacterCodes2["openBrace"] = 123] = "openBrace";
  CharacterCodes2[CharacterCodes2["openBracket"] = 91] = "openBracket";
  CharacterCodes2[CharacterCodes2["plus"] = 43] = "plus";
  CharacterCodes2[CharacterCodes2["slash"] = 47] = "slash";
  CharacterCodes2[CharacterCodes2["formFeed"] = 12] = "formFeed";
  CharacterCodes2[CharacterCodes2["tab"] = 9] = "tab";
})(CharacterCodes || (CharacterCodes = {}));

// node_modules/jsonc-parser/lib/esm/impl/string-intern.js
var cachedSpaces = new Array(20).fill(0).map((_, index) => {
  return " ".repeat(index);
});
var maxCachedValues = 200;
var cachedBreakLinesWithSpaces = {
  " ": {
    "\n": new Array(maxCachedValues).fill(0).map((_, index) => {
      return "\n" + " ".repeat(index);
    }),
    "\r": new Array(maxCachedValues).fill(0).map((_, index) => {
      return "\r" + " ".repeat(index);
    }),
    "\r\n": new Array(maxCachedValues).fill(0).map((_, index) => {
      return "\r\n" + " ".repeat(index);
    })
  },
  "	": {
    "\n": new Array(maxCachedValues).fill(0).map((_, index) => {
      return "\n" + "	".repeat(index);
    }),
    "\r": new Array(maxCachedValues).fill(0).map((_, index) => {
      return "\r" + "	".repeat(index);
    }),
    "\r\n": new Array(maxCachedValues).fill(0).map((_, index) => {
      return "\r\n" + "	".repeat(index);
    })
  }
};

// node_modules/jsonc-parser/lib/esm/impl/parser.js
var ParseOptions;
(function(ParseOptions2) {
  ParseOptions2.DEFAULT = {
    allowTrailingComma: false
  };
})(ParseOptions || (ParseOptions = {}));
function parseTree(text, errors = [], options = ParseOptions.DEFAULT) {
  let currentParent = { type: "array", offset: -1, length: -1, children: [], parent: void 0 };
  function ensurePropertyComplete(endOffset) {
    if (currentParent.type === "property") {
      currentParent.length = endOffset - currentParent.offset;
      currentParent = currentParent.parent;
    }
  }
  function onValue(valueNode) {
    currentParent.children.push(valueNode);
    return valueNode;
  }
  const visitor = {
    onObjectBegin: (offset) => {
      currentParent = onValue({ type: "object", offset, length: -1, parent: currentParent, children: [] });
    },
    onObjectProperty: (name, offset, length) => {
      currentParent = onValue({ type: "property", offset, length: -1, parent: currentParent, children: [] });
      currentParent.children.push({ type: "string", value: name, offset, length, parent: currentParent });
    },
    onObjectEnd: (offset, length) => {
      ensurePropertyComplete(offset + length);
      currentParent.length = offset + length - currentParent.offset;
      currentParent = currentParent.parent;
      ensurePropertyComplete(offset + length);
    },
    onArrayBegin: (offset, length) => {
      currentParent = onValue({ type: "array", offset, length: -1, parent: currentParent, children: [] });
    },
    onArrayEnd: (offset, length) => {
      currentParent.length = offset + length - currentParent.offset;
      currentParent = currentParent.parent;
      ensurePropertyComplete(offset + length);
    },
    onLiteralValue: (value, offset, length) => {
      onValue({ type: getNodeType(value), offset, length, parent: currentParent, value });
      ensurePropertyComplete(offset + length);
    },
    onSeparator: (sep2, offset, length) => {
      if (currentParent.type === "property") {
        if (sep2 === ":") {
          currentParent.colonOffset = offset;
        } else if (sep2 === ",") {
          ensurePropertyComplete(offset);
        }
      }
    },
    onError: (error, offset, length) => {
      errors.push({ error, offset, length });
    }
  };
  visit(text, visitor, options);
  const result = currentParent.children[0];
  if (result) {
    delete result.parent;
  }
  return result;
}
function findNodeAtLocation(root, path) {
  if (!root) {
    return void 0;
  }
  let node = root;
  for (let segment of path) {
    if (typeof segment === "string") {
      if (node.type !== "object" || !Array.isArray(node.children)) {
        return void 0;
      }
      let found = false;
      for (const propertyNode of node.children) {
        if (Array.isArray(propertyNode.children) && propertyNode.children[0].value === segment && propertyNode.children.length === 2) {
          node = propertyNode.children[1];
          found = true;
          break;
        }
      }
      if (!found) {
        return void 0;
      }
    } else {
      const index = segment;
      if (node.type !== "array" || index < 0 || !Array.isArray(node.children) || index >= node.children.length) {
        return void 0;
      }
      node = node.children[index];
    }
  }
  return node;
}
function getNodeValue(node) {
  switch (node.type) {
    case "array":
      return node.children.map(getNodeValue);
    case "object":
      const obj = /* @__PURE__ */ Object.create(null);
      for (let prop of node.children) {
        const valueNode = prop.children[1];
        if (valueNode) {
          obj[prop.children[0].value] = getNodeValue(valueNode);
        }
      }
      return obj;
    case "null":
    case "string":
    case "number":
    case "boolean":
      return node.value;
    default:
      return void 0;
  }
}
function visit(text, visitor, options = ParseOptions.DEFAULT) {
  const _scanner = createScanner(text, false);
  const _jsonPath = [];
  let suppressedCallbacks = 0;
  function toNoArgVisit(visitFunction) {
    return visitFunction ? () => suppressedCallbacks === 0 && visitFunction(_scanner.getTokenOffset(), _scanner.getTokenLength(), _scanner.getTokenStartLine(), _scanner.getTokenStartCharacter()) : () => true;
  }
  function toOneArgVisit(visitFunction) {
    return visitFunction ? (arg) => suppressedCallbacks === 0 && visitFunction(arg, _scanner.getTokenOffset(), _scanner.getTokenLength(), _scanner.getTokenStartLine(), _scanner.getTokenStartCharacter()) : () => true;
  }
  function toOneArgVisitWithPath(visitFunction) {
    return visitFunction ? (arg) => suppressedCallbacks === 0 && visitFunction(arg, _scanner.getTokenOffset(), _scanner.getTokenLength(), _scanner.getTokenStartLine(), _scanner.getTokenStartCharacter(), () => _jsonPath.slice()) : () => true;
  }
  function toBeginVisit(visitFunction) {
    return visitFunction ? () => {
      if (suppressedCallbacks > 0) {
        suppressedCallbacks++;
      } else {
        let cbReturn = visitFunction(_scanner.getTokenOffset(), _scanner.getTokenLength(), _scanner.getTokenStartLine(), _scanner.getTokenStartCharacter(), () => _jsonPath.slice());
        if (cbReturn === false) {
          suppressedCallbacks = 1;
        }
      }
    } : () => true;
  }
  function toEndVisit(visitFunction) {
    return visitFunction ? () => {
      if (suppressedCallbacks > 0) {
        suppressedCallbacks--;
      }
      if (suppressedCallbacks === 0) {
        visitFunction(_scanner.getTokenOffset(), _scanner.getTokenLength(), _scanner.getTokenStartLine(), _scanner.getTokenStartCharacter());
      }
    } : () => true;
  }
  const onObjectBegin = toBeginVisit(visitor.onObjectBegin), onObjectProperty = toOneArgVisitWithPath(visitor.onObjectProperty), onObjectEnd = toEndVisit(visitor.onObjectEnd), onArrayBegin = toBeginVisit(visitor.onArrayBegin), onArrayEnd = toEndVisit(visitor.onArrayEnd), onLiteralValue = toOneArgVisitWithPath(visitor.onLiteralValue), onSeparator = toOneArgVisit(visitor.onSeparator), onComment = toNoArgVisit(visitor.onComment), onError = toOneArgVisit(visitor.onError);
  const disallowComments = options && options.disallowComments;
  const allowTrailingComma = options && options.allowTrailingComma;
  function scanNext() {
    while (true) {
      const token = _scanner.scan();
      switch (_scanner.getTokenError()) {
        case 4:
          handleError(
            14
            /* ParseErrorCode.InvalidUnicode */
          );
          break;
        case 5:
          handleError(
            15
            /* ParseErrorCode.InvalidEscapeCharacter */
          );
          break;
        case 3:
          handleError(
            13
            /* ParseErrorCode.UnexpectedEndOfNumber */
          );
          break;
        case 1:
          if (!disallowComments) {
            handleError(
              11
              /* ParseErrorCode.UnexpectedEndOfComment */
            );
          }
          break;
        case 2:
          handleError(
            12
            /* ParseErrorCode.UnexpectedEndOfString */
          );
          break;
        case 6:
          handleError(
            16
            /* ParseErrorCode.InvalidCharacter */
          );
          break;
      }
      switch (token) {
        case 12:
        case 13:
          if (disallowComments) {
            handleError(
              10
              /* ParseErrorCode.InvalidCommentToken */
            );
          } else {
            onComment();
          }
          break;
        case 16:
          handleError(
            1
            /* ParseErrorCode.InvalidSymbol */
          );
          break;
        case 15:
        case 14:
          break;
        default:
          return token;
      }
    }
  }
  function handleError(error, skipUntilAfter = [], skipUntil = []) {
    onError(error);
    if (skipUntilAfter.length + skipUntil.length > 0) {
      let token = _scanner.getToken();
      while (token !== 17) {
        if (skipUntilAfter.indexOf(token) !== -1) {
          scanNext();
          break;
        } else if (skipUntil.indexOf(token) !== -1) {
          break;
        }
        token = scanNext();
      }
    }
  }
  function parseString(isValue) {
    const value = _scanner.getTokenValue();
    if (isValue) {
      onLiteralValue(value);
    } else {
      onObjectProperty(value);
      _jsonPath.push(value);
    }
    scanNext();
    return true;
  }
  function parseLiteral() {
    switch (_scanner.getToken()) {
      case 11:
        const tokenValue = _scanner.getTokenValue();
        let value = Number(tokenValue);
        if (isNaN(value)) {
          handleError(
            2
            /* ParseErrorCode.InvalidNumberFormat */
          );
          value = 0;
        }
        onLiteralValue(value);
        break;
      case 7:
        onLiteralValue(null);
        break;
      case 8:
        onLiteralValue(true);
        break;
      case 9:
        onLiteralValue(false);
        break;
      default:
        return false;
    }
    scanNext();
    return true;
  }
  function parseProperty() {
    if (_scanner.getToken() !== 10) {
      handleError(3, [], [
        2,
        5
        /* SyntaxKind.CommaToken */
      ]);
      return false;
    }
    parseString(false);
    if (_scanner.getToken() === 6) {
      onSeparator(":");
      scanNext();
      if (!parseValue()) {
        handleError(4, [], [
          2,
          5
          /* SyntaxKind.CommaToken */
        ]);
      }
    } else {
      handleError(5, [], [
        2,
        5
        /* SyntaxKind.CommaToken */
      ]);
    }
    _jsonPath.pop();
    return true;
  }
  function parseObject() {
    onObjectBegin();
    scanNext();
    let needsComma = false;
    while (_scanner.getToken() !== 2 && _scanner.getToken() !== 17) {
      if (_scanner.getToken() === 5) {
        if (!needsComma) {
          handleError(4, [], []);
        }
        onSeparator(",");
        scanNext();
        if (_scanner.getToken() === 2 && allowTrailingComma) {
          break;
        }
      } else if (needsComma) {
        handleError(6, [], []);
      }
      if (!parseProperty()) {
        handleError(4, [], [
          2,
          5
          /* SyntaxKind.CommaToken */
        ]);
      }
      needsComma = true;
    }
    onObjectEnd();
    if (_scanner.getToken() !== 2) {
      handleError(7, [
        2
        /* SyntaxKind.CloseBraceToken */
      ], []);
    } else {
      scanNext();
    }
    return true;
  }
  function parseArray() {
    onArrayBegin();
    scanNext();
    let isFirstElement = true;
    let needsComma = false;
    while (_scanner.getToken() !== 4 && _scanner.getToken() !== 17) {
      if (_scanner.getToken() === 5) {
        if (!needsComma) {
          handleError(4, [], []);
        }
        onSeparator(",");
        scanNext();
        if (_scanner.getToken() === 4 && allowTrailingComma) {
          break;
        }
      } else if (needsComma) {
        handleError(6, [], []);
      }
      if (isFirstElement) {
        _jsonPath.push(0);
        isFirstElement = false;
      } else {
        _jsonPath[_jsonPath.length - 1]++;
      }
      if (!parseValue()) {
        handleError(4, [], [
          4,
          5
          /* SyntaxKind.CommaToken */
        ]);
      }
      needsComma = true;
    }
    onArrayEnd();
    if (!isFirstElement) {
      _jsonPath.pop();
    }
    if (_scanner.getToken() !== 4) {
      handleError(8, [
        4
        /* SyntaxKind.CloseBracketToken */
      ], []);
    } else {
      scanNext();
    }
    return true;
  }
  function parseValue() {
    switch (_scanner.getToken()) {
      case 3:
        return parseArray();
      case 1:
        return parseObject();
      case 10:
        return parseString(true);
      default:
        return parseLiteral();
    }
  }
  scanNext();
  if (_scanner.getToken() === 17) {
    if (options.allowEmptyContent) {
      return true;
    }
    handleError(4, [], []);
    return false;
  }
  if (!parseValue()) {
    handleError(4, [], []);
    return false;
  }
  if (_scanner.getToken() !== 17) {
    handleError(9, [], []);
  }
  return true;
}
function getNodeType(value) {
  switch (typeof value) {
    case "boolean":
      return "boolean";
    case "number":
      return "number";
    case "string":
      return "string";
    case "object": {
      if (!value) {
        return "null";
      } else if (Array.isArray(value)) {
        return "array";
      }
      return "object";
    }
    default:
      return "null";
  }
}

// node_modules/jsonc-parser/lib/esm/main.js
var ScanError;
(function(ScanError2) {
  ScanError2[ScanError2["None"] = 0] = "None";
  ScanError2[ScanError2["UnexpectedEndOfComment"] = 1] = "UnexpectedEndOfComment";
  ScanError2[ScanError2["UnexpectedEndOfString"] = 2] = "UnexpectedEndOfString";
  ScanError2[ScanError2["UnexpectedEndOfNumber"] = 3] = "UnexpectedEndOfNumber";
  ScanError2[ScanError2["InvalidUnicode"] = 4] = "InvalidUnicode";
  ScanError2[ScanError2["InvalidEscapeCharacter"] = 5] = "InvalidEscapeCharacter";
  ScanError2[ScanError2["InvalidCharacter"] = 6] = "InvalidCharacter";
})(ScanError || (ScanError = {}));
var SyntaxKind;
(function(SyntaxKind2) {
  SyntaxKind2[SyntaxKind2["OpenBraceToken"] = 1] = "OpenBraceToken";
  SyntaxKind2[SyntaxKind2["CloseBraceToken"] = 2] = "CloseBraceToken";
  SyntaxKind2[SyntaxKind2["OpenBracketToken"] = 3] = "OpenBracketToken";
  SyntaxKind2[SyntaxKind2["CloseBracketToken"] = 4] = "CloseBracketToken";
  SyntaxKind2[SyntaxKind2["CommaToken"] = 5] = "CommaToken";
  SyntaxKind2[SyntaxKind2["ColonToken"] = 6] = "ColonToken";
  SyntaxKind2[SyntaxKind2["NullKeyword"] = 7] = "NullKeyword";
  SyntaxKind2[SyntaxKind2["TrueKeyword"] = 8] = "TrueKeyword";
  SyntaxKind2[SyntaxKind2["FalseKeyword"] = 9] = "FalseKeyword";
  SyntaxKind2[SyntaxKind2["StringLiteral"] = 10] = "StringLiteral";
  SyntaxKind2[SyntaxKind2["NumericLiteral"] = 11] = "NumericLiteral";
  SyntaxKind2[SyntaxKind2["LineCommentTrivia"] = 12] = "LineCommentTrivia";
  SyntaxKind2[SyntaxKind2["BlockCommentTrivia"] = 13] = "BlockCommentTrivia";
  SyntaxKind2[SyntaxKind2["LineBreakTrivia"] = 14] = "LineBreakTrivia";
  SyntaxKind2[SyntaxKind2["Trivia"] = 15] = "Trivia";
  SyntaxKind2[SyntaxKind2["Unknown"] = 16] = "Unknown";
  SyntaxKind2[SyntaxKind2["EOF"] = 17] = "EOF";
})(SyntaxKind || (SyntaxKind = {}));
var parseTree2 = parseTree;
var findNodeAtLocation2 = findNodeAtLocation;
var getNodeValue2 = getNodeValue;
var ParseErrorCode;
(function(ParseErrorCode2) {
  ParseErrorCode2[ParseErrorCode2["InvalidSymbol"] = 1] = "InvalidSymbol";
  ParseErrorCode2[ParseErrorCode2["InvalidNumberFormat"] = 2] = "InvalidNumberFormat";
  ParseErrorCode2[ParseErrorCode2["PropertyNameExpected"] = 3] = "PropertyNameExpected";
  ParseErrorCode2[ParseErrorCode2["ValueExpected"] = 4] = "ValueExpected";
  ParseErrorCode2[ParseErrorCode2["ColonExpected"] = 5] = "ColonExpected";
  ParseErrorCode2[ParseErrorCode2["CommaExpected"] = 6] = "CommaExpected";
  ParseErrorCode2[ParseErrorCode2["CloseBraceExpected"] = 7] = "CloseBraceExpected";
  ParseErrorCode2[ParseErrorCode2["CloseBracketExpected"] = 8] = "CloseBracketExpected";
  ParseErrorCode2[ParseErrorCode2["EndOfFileExpected"] = 9] = "EndOfFileExpected";
  ParseErrorCode2[ParseErrorCode2["InvalidCommentToken"] = 10] = "InvalidCommentToken";
  ParseErrorCode2[ParseErrorCode2["UnexpectedEndOfComment"] = 11] = "UnexpectedEndOfComment";
  ParseErrorCode2[ParseErrorCode2["UnexpectedEndOfString"] = 12] = "UnexpectedEndOfString";
  ParseErrorCode2[ParseErrorCode2["UnexpectedEndOfNumber"] = 13] = "UnexpectedEndOfNumber";
  ParseErrorCode2[ParseErrorCode2["InvalidUnicode"] = 14] = "InvalidUnicode";
  ParseErrorCode2[ParseErrorCode2["InvalidEscapeCharacter"] = 15] = "InvalidEscapeCharacter";
  ParseErrorCode2[ParseErrorCode2["InvalidCharacter"] = 16] = "InvalidCharacter";
})(ParseErrorCode || (ParseErrorCode = {}));

// src/check.ts
var ENV = "https://docs.capy.ai/environment";
var SKILL = "https://docs.capy.ai/skills";
var DOCS = {
  "CD-SETUP-001": ENV + "#keeping-setup-in-the-repository",
  "CD-JSON-001": ENV + "#keeping-setup-in-the-repository",
  "CD-SCHEMA-001": ENV + "#keeping-setup-in-the-repository",
  "CD-SCHEMA-002": ENV + "#keeping-setup-in-the-repository",
  "CD-SCHEMA-003": ENV + "#keeping-setup-in-the-repository",
  "CD-SCHEMA-004": SKILL,
  "CD-SCHEMA-005": SKILL,
  "CD-TIME-001": ENV + "#the-two-setup-phases",
  "CD-TIME-002": ENV + "#the-two-setup-phases",
  "CD-PORT-001": ENV + "#startup",
  "CD-PORT-002": "https://docs.capy.ai/machines#previews",
  "CD-PORT-003": ENV + "#startup",
  "CD-PORT-004": ENV + "#startup",
  "CD-NAME-001": ENV + "#commands",
  "CD-REPO-001": ENV + "#how-scripts-execute",
  "CD-REPO-002": ENV + "#initialize",
  "CD-REPO-003": ENV + "#commands",
  "CD-REPO-004": ENV + "#initialize",
  "CD-SECRET-001": "https://docs.capy.ai/secrets",
  "CD-START-001": ENV + "#startup",
  "CD-START-002": ENV + "#startup",
  "CD-START-003": ENV + "#startup",
  "CD-LIFE-001": SKILL,
  "CD-LIFE-002": ENV + "#refresh",
  "CD-CMD-001": ENV + "#commands"
};
var SETUP = ".capy/setup.json";
var TOP = ["$schema", "format_version", "scripts", "timeouts", "startup", "commands"];
var PHASES = ["initialize", "refresh"];
var ENTRY = ["name", "command", "icon", "port", "timeout"];
var MISPLACED = {
  vm_size: "machine size stays in the app; the file never carries it",
  hooks: "tool hooks stay in the app; the file never carries them",
  repository: "the file is the repository's entry without the repository name",
  branch: "the file is the repository's entry without the branch",
  repositories: "the file is one repository's entry, not the project document"
};
var LOCKS = {
  npm: ["package-lock.json", "npm-shrinkwrap.json"],
  pnpm: ["pnpm-lock.yaml"],
  yarn: ["yarn.lock"],
  bun: ["bun.lock", "bun.lockb"]
};
var BUILTINS = /* @__PURE__ */ new Set(["add", "audit", "bin", "config", "create", "dedupe", "deploy", "dlx", "doctor", "env", "exec", "fetch", "i", "import", "info", "init", "install", "licenses", "link", "list", "ls", "outdated", "pack", "patch", "plugin", "prune", "publish", "rebuild", "remove", "rm", "root", "set", "setup", "store", "unlink", "up", "update", "upgrade", "version", "why", "workspace", "workspaces"]);
var SCOPED = /* @__PURE__ */ new Set(["-F", "--filter", "-r", "--recursive", "-w", "--workspace", "--workspaces", "-ws", "--prefix", "--dir", "-C", "--cwd", "-g", "--global"]);
var SECRETS = [
  /gh[pousr]_[A-Za-z0-9]{36,}/g,
  /github_pat_[A-Za-z0-9_]{22,}/g,
  /glpat-[A-Za-z0-9_-]{20,}/g,
  /npm_[A-Za-z0-9]{36}/g,
  /\bsk-(?:proj-|ant-)?(?=[A-Za-z0-9_-]*\d)[A-Za-z0-9_-]{32,}/g,
  /AKIA[0-9A-Z]{16}/g,
  /AIza[0-9A-Za-z_-]{35}/g,
  /xox[abposr]-[A-Za-z0-9-]{10,}/g,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/g,
  /[a-z][a-z0-9+.-]*:\/\/[^\s:@\/"'$]+:[^\s@\/"'$]+@/gi
];
var INSTALL = /\b(?:npm|pnpm|yarn|bun)\s+(?:install|ci|i|add)\b|\bpip3?\s+install\b|\buv\s+(?:sync|pip\s+install)\b|\bpoetry\s+install\b|\bbundle\s+install\b|\bapt(?:-get)?\s+install\b/;
var BUILD = /\b(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?build\b|\b(?:cargo|go|swift)\s+build\b|\bdocker\s+build\b|\bmigrat(?:e|ion)\b|\bprisma\s+db\s+push\b/;
var DEV = /\b(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?(?:dev|start|serve|preview)\b|\bnext\s+(?:dev|start)\b|\bvite\b(?!\s+build)|\buvicorn\b|\bgunicorn\b|\bflask\s+run\b|\bmanage\.py\s+runserver\b|\brails\s+s(?:erver)?\b|\bhttp\.server\b/;
var HEAVY = /\bplaywright\s+install\b|\bapt(?:-get)?\s+install\b|\b(?:cargo|go|swift)\s+build\b|\bdocker\s+build\b|\b(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?build\b/;
var JS_INSTALL = /\b(?:npm|pnpm|bun)\s+(?:install|ci|i)\b|\byarn(?:\s+install)?\s*(?:$|&&|;|\n|--)/m;
var PORT_FLAG = /(?:--port[=\s]+|(?:^|\s)-p\s+|\bPORT=)(\d+)\b/;
function check(target, requireSetup = false) {
  const stat = statSync(target, { throwIfNoEntry: false });
  if (!stat) throw new Error(`${target} does not exist`);
  const setupPath = stat?.isFile() ? resolve(target) : join(resolve(target), SETUP);
  const root = stat?.isFile() ? dirname(setupPath).endsWith(sep + ".capy") ? dirname(dirname(setupPath)) : dirname(setupPath) : resolve(target);
  const file = relative(root, setupPath);
  if (!lstatSync(setupPath, { throwIfNoEntry: false })) {
    const finding = requireSetup ? { ruleId: "CD-SETUP-001", severity: "error", message: "No " + SETUP + " found and --require-setup is set.", docs: DOCS["CD-SETUP-001"], file } : { ruleId: "CD-SETUP-001", severity: "info", message: "No " + SETUP + " found; nothing to check.", docs: DOCS["CD-SETUP-001"], file };
    return { setupFound: false, findings: [finding] };
  }
  const text = readFileSync(setupPath, "utf8");
  return { setupFound: true, findings: validate(text, root, file) };
}
function validate(text, root, file = SETUP) {
  const findings = [];
  const lineStarts = [0, ...[...text.matchAll(/\n/g)].map((m) => m.index + 1)];
  const at = (offset) => {
    const line = lineStarts.findLastIndex((s) => s <= offset);
    return { line: line + 1, column: offset - lineStarts[line] + 1 };
  };
  const add = (ruleId, severity, message, offset) => findings.push({ ruleId, severity, message, docs: DOCS[ruleId], file, ...offset === void 0 ? {} : at(offset) });
  const errors = [];
  const tree = parseTree2(text, errors, { disallowComments: true, allowTrailingComma: false });
  if (errors.length || !tree) {
    add("CD-JSON-001", "error", "Not valid JSON.", errors[0]?.offset ?? 0);
    return findings;
  }
  if (tree.type !== "object") {
    add("CD-SCHEMA-003", "error", "The setup file must be a JSON object.", tree.offset);
    return findings;
  }
  const unknownKeys = (node, allowed, where) => {
    for (const prop of node.children ?? []) {
      const key = String(prop.children?.[0].value);
      if (allowed.includes(key)) continue;
      const why = where === "" ? MISPLACED[key] : void 0;
      add("CD-SCHEMA-004", "error", 'Unknown key "' + where + key + '"' + (why ? ": " + why + "." : "; Capy rejects unknown keys."), prop.offset);
    }
  };
  const required = (node, key, where) => {
    const found = findNodeAtLocation2(node, [key]);
    if (!found) add("CD-SCHEMA-005", "error", 'Missing required key "' + where + key + '"' + (where === "scripts." ? '; use "" when the phase has no work.' : "; use [] when there are none."), node.offset);
    return found;
  };
  const typed = (node, type, label) => {
    if (node.type === type) return true;
    add("CD-SCHEMA-003", "error", '"' + label + '" must be ' + (type === "array" ? "an array" : "a" + (type === "object" ? "n " : " ") + type) + ".", node.offset);
    return false;
  };
  const integer = (node, label, min, max, ruleId) => {
    const value = getNodeValue2(node);
    if (!Number.isInteger(value)) return add(ruleId, "error", '"' + label + '" must be an integer from ' + min + " to " + max + ".", node.offset);
    if (value < min || value > max) add(ruleId, "error", '"' + label + '" is ' + value + "; Capy allows " + min + " to " + max + ".", node.offset);
  };
  unknownKeys(tree, TOP, "");
  const schema = findNodeAtLocation2(tree, ["$schema"]);
  if (schema) typed(schema, "string", "$schema");
  const version = findNodeAtLocation2(tree, ["format_version"]);
  if (!version) add("CD-SCHEMA-001", "warning", 'Missing "format_version"; the documented value is 1.', tree.offset);
  else if (version.value !== 1) add("CD-SCHEMA-002", "error", '"format_version" is ' + JSON.stringify(getNodeValue2(version)) + "; the only documented value is 1.", version.offset);
  const scripts = {};
  const scriptsNode = required(tree, "scripts", "");
  if (scriptsNode && typed(scriptsNode, "object", "scripts")) {
    unknownKeys(scriptsNode, PHASES, "scripts.");
    for (const phase of PHASES) {
      const node = required(scriptsNode, phase, "scripts.");
      if (node && typed(node, "string", "scripts." + phase)) scripts[phase] = { text: node.value, node };
    }
  }
  const timeouts = findNodeAtLocation2(tree, ["timeouts"]);
  if (timeouts && typed(timeouts, "object", "timeouts")) {
    unknownKeys(timeouts, PHASES, "timeouts.");
    for (const phase of PHASES) {
      const node = findNodeAtLocation2(timeouts, [phase]);
      if (node) integer(node, "timeouts." + phase, 60, 3600, "CD-TIME-001");
    }
  }
  const entries = [];
  for (const list of ["startup", "commands"]) {
    const listNode = required(tree, list, "");
    if (!listNode || !typed(listNode, "array", list)) continue;
    for (const [i, node] of (listNode.children ?? []).entries()) {
      const label = list + "[" + i + "]";
      if (!typed(node, "object", label)) continue;
      unknownKeys(node, ENTRY, label + ".");
      const name = findNodeAtLocation2(node, ["name"]);
      const command = findNodeAtLocation2(node, ["command"]);
      const port = findNodeAtLocation2(node, ["port"]);
      const timeout = findNodeAtLocation2(node, ["timeout"]);
      const icon = findNodeAtLocation2(node, ["icon"]);
      if (icon) typed(icon, "string", label + ".icon");
      if (timeout) integer(timeout, label + ".timeout", 1, 3600, "CD-TIME-002");
      let portValue;
      if (port) {
        const value = getNodeValue2(port);
        if (!Number.isInteger(value) || value < 1 || value > 65535) add("CD-PORT-001", "error", '"' + label + '.port" must be an integer from 1 to 65535.', port.offset);
        else if ([8090, 8484, 8485, 49983].includes(value) || value >= 61e3 && value <= 61999) add("CD-PORT-002", "error", "Port " + value + " in " + label + " is reserved for Capy (8090, 8484, 8485, 49983, 61000-61999).", port.offset);
        else portValue = value;
      }
      const valid = (n, key) => {
        if (n?.type === "string" && n.value.trim() !== "") return true;
        add("CD-SCHEMA-003", "error", '"' + label + "." + key + '" must be a non-empty string.', (n ?? node).offset);
        return false;
      };
      if (valid(name, "name") && valid(command, "command") && command && name) entries.push({ list, name: name.value, command: command.value, port: portValue, declaresPort: port !== void 0, node: command });
    }
  }
  for (const list of ["startup", "commands"]) {
    const seen = /* @__PURE__ */ new Set();
    for (const e of entries.filter((e2) => e2.list === list)) {
      if (seen.has(e.name)) add("CD-NAME-001", "warning", "Duplicate " + list + ' name "' + e.name + '".', e.node.offset);
      seen.add(e.name);
    }
  }
  const startupPorts = /* @__PURE__ */ new Map();
  for (const e of entries.filter((e2) => e2.list === "startup" && e2.port !== void 0)) {
    const other = startupPorts.get(e.port);
    if (other) add("CD-PORT-003", "error", 'Startup entries "' + other + '" and "' + e.name + '" both declare port ' + e.port + ".", e.node.offset);
    else startupPorts.set(e.port, e.name);
  }
  for (const e of entries.filter((e2) => e2.list === "commands" && e2.port !== void 0)) {
    const other = startupPorts.get(e.port);
    if (other) add("CD-PORT-003", "warning", 'Command "' + e.name + '" declares port ' + e.port + ', already used by startup entry "' + other + '".', e.node.offset);
  }
  for (const e of entries) {
    const flag = e.command.match(PORT_FLAG);
    if (flag && !/\bdocker\b/.test(e.command) && e.port !== void 0 && Number(flag[1]) !== e.port) add("CD-PORT-004", "error", '"' + e.name + '" declares port ' + e.port + " but its command uses " + flag[1] + ".", e.node.offset);
  }
  for (const e of entries.filter((e2) => e2.list === "startup")) {
    if (INSTALL.test(e.command) || BUILD.test(e.command)) add("CD-START-001", "warning", 'Startup entry "' + e.name + '" looks like it installs, builds, or migrates; that belongs in initialize or a command.', e.node.offset);
    if (/\bnohup\b|(?<![&>|])&(?![&>])|\b(?:while|until)\b[\s\S]*\bsleep\b/.test(e.command)) add("CD-START-002", "warning", 'Startup entry "' + e.name + '" backgrounds or polls; run the server in the foreground and declare its port.', e.node.offset);
    if (!e.declaresPort && DEV.test(e.command)) add("CD-START-003", "warning", 'Startup entry "' + e.name + '" looks like a server but declares no port, so it is never ready.', e.node.offset);
  }
  for (const phase of PHASES) {
    const s = scripts[phase];
    if (s && s.text.split(/\n|&&|\|\||;/).some((part) => DEV.test(part) && !INSTALL.test(part))) add("CD-LIFE-001", "warning", "scripts." + phase + " looks like it starts a dev server; a phase never starts a server, and it is killed at its timeout.", s.node.offset);
  }
  if (scripts.initialize && scripts.refresh) {
    const heavy = scripts.refresh.text.match(HEAVY);
    if (heavy && scripts.initialize.text.includes(heavy[0]) && !/\bif\b|\[\[?\s|\|\|\s*exit\b/.test(scripts.refresh.text)) add("CD-LIFE-002", "info", 'scripts.refresh repeats "' + heavy[0] + '" from initialize; refresh runs on most boots, so keep it to what a moved checkout needs.', scripts.refresh.node.offset);
  }
  const ignored = /* @__PURE__ */ new Set(["node_modules", ".venv", "venv", "dist", "build", "out", "target", ...statSync(join(root, ".gitignore"), { throwIfNoEntry: false })?.isFile() ? readFileSync(join(root, ".gitignore"), "utf8").split("\n").map((l) => l.trim().replace(/^\/|\/$/g, "")) : []]);
  const exists = (rel) => {
    const p = resolve(root, rel);
    return !p.startsWith(root + sep) || ignored.has(rel.replace(/^\.\//, "").split("/")[0]) || ignored.has(rel.replace(/^\.\//, "")) || existsSync(p);
  };
  const pkgPath = join(root, "package.json");
  const pkg = existsSync(pkgPath) && realpathSync(pkgPath).startsWith(realpathSync(root) + sep) ? safeJson(readFileSync(pkgPath, "utf8")) : void 0;
  const pkgScripts = pkg === void 0 ? void 0 : pkg.scripts;
  const locks = Object.entries(LOCKS).filter(([, names]) => names.some((n) => existsSync(join(root, n)))).map(([pm]) => pm);
  const commands = [
    ...PHASES.flatMap((p) => scripts[p] ? [{ text: scripts[p].text, offset: scripts[p].node.offset }] : []),
    ...entries.map((e) => ({ text: e.command, offset: e.node.offset }))
  ];
  for (const c of commands) {
    for (const tokens of segments(c.text)) {
      const [head, arg] = tokens;
      const path = scriptPath(tokens);
      if (path && !exists(path)) add("CD-REPO-001", existsSync(dirname(resolve(root, path))) ? "error" : "warning", "References " + path + ", which does not exist in the repository" + (existsSync(dirname(resolve(root, path))) ? "." : " unless a setup step creates it."), c.offset);
      const scoped = tokens.some((t) => SCOPED.has(t));
      const lock = LOCKS[head];
      if (lock && !scoped && locks.length && !locks.includes(head) && isInstall(tokens)) add("CD-REPO-002", "warning", "Runs " + head + " " + (arg ?? "") + " but the repository's lockfile is for " + locks.join(", ") + ".", c.offset);
      const inv = lock && !scoped ? invocation(tokens) : void 0;
      if (!inv) continue;
      if (pkgScripts && !Object.hasOwn(pkgScripts, inv.script)) add("CD-REPO-003", "warning", "Runs " + inv.pm + ' script "' + inv.script + '" but package.json has no such script.', c.offset);
    }
  }
  const init = scripts.initialize;
  if (init && (pkgScripts || locks.length) && !segments(init.text).some(scriptPath) && !JS_INSTALL.test(init.text)) add("CD-REPO-004", "warning", "The repository has JavaScript dependencies but scripts.initialize has no install step.", init.node.offset);
  for (const pattern of SECRETS) {
    for (const m of text.matchAll(pattern)) add("CD-SECRET-001", "error", "Secret-looking literal committed in setup; reference a Capy environment variable instead.", m.index);
  }
  if (pkgScripts) {
    for (const name of ["test", "lint", "typecheck"]) {
      if (!Object.hasOwn(pkgScripts, name)) continue;
      const covered = entries.some((e) => e.list === "commands" && (e.name === name || new RegExp("\\b" + name + "\\b").test(e.command)));
      if (!covered) add("CD-CMD-001", "info", 'package.json has a "' + name + '" script but no Capy command runs it.', findNodeAtLocation2(tree, ["commands"])?.offset ?? tree.offset);
    }
  }
  return findings.sort((a, b) => (a.line ?? 0) - (b.line ?? 0) || (a.column ?? 0) - (b.column ?? 0));
}
function safeJson(text) {
  try {
    const parsed = JSON.parse(text);
    const scripts = typeof parsed === "object" && parsed !== null && "scripts" in parsed ? parsed.scripts : {};
    return { scripts: typeof scripts === "object" && scripts !== null && !Array.isArray(scripts) ? scripts : {} };
  } catch {
    return void 0;
  }
}
function segments(command) {
  const result = [];
  for (const raw of command.split(/\n|&&|\|\||;|\|/)) {
    const tokens = raw.trim().replace(/^[({]\s*/, "").split(/\s+/).filter(Boolean);
    while (tokens.length && (/^[A-Za-z_][A-Za-z0-9_]*=/.test(tokens[0]) || tokens[0] === "exec" || tokens[0] === "sudo")) tokens.shift();
    if (!tokens.length || tokens[0].startsWith("#")) continue;
    if (tokens[0] === "cd" || tokens[0] === "pushd") break;
    result.push(tokens.map((t) => t.replace(/^["']|["')}]+$/g, "")));
  }
  return result;
}
function scriptPath(tokens) {
  const [head, arg] = tokens;
  const local = (p) => p !== void 0 && !/^[-/~$]/.test(p) && !/[*?$\x60{}]/.test(p);
  if (head.startsWith("./") && local(head)) return head;
  if (["bash", "sh", "zsh", "source", ".", "python", "python3", "node"].includes(head) && local(arg) && /\/|\.\w+$/.test(arg)) return arg;
  const file = tokens.findIndex((t) => t === "-f" || t === "--file");
  if (tokens.includes("compose") && file > 0 && local(tokens[file + 1])) return tokens[file + 1];
  return void 0;
}
function isInstall(tokens) {
  const [head, verb, ...rest] = tokens;
  if (head === "yarn" && (verb === void 0 || verb.startsWith("-"))) return true;
  if (!["install", "i", "ci"].includes(verb ?? "")) return false;
  return rest.every((t) => t.startsWith("-"));
}
function invocation(tokens) {
  const [pm, verb, script] = tokens;
  if (verb === void 0 || verb.startsWith("-") || verb.includes("$")) return void 0;
  if (verb === "run" || verb === "run-script") return script && !script.startsWith("-") && !script.includes("$") ? { pm, script } : void 0;
  if (verb === "test" || verb === "start") return pm === "bun" ? void 0 : { pm, script: verb };
  if (pm === "npm" || pm === "bun" || BUILTINS.has(verb)) return void 0;
  return { pm, script: verb };
}

// src/run.ts
var RANK = { info: 0, warning: 1, error: 2 };
var FORMATS = ["text", "json", "github"];
var USAGE = "Usage: capy-doctor [path] [--format text|json|github] [--fail-on error|warning|info] [--require-setup]";
function tally(findings) {
  const result = { error: 0, warning: 0, info: 0 };
  for (const f of findings) result[f.severity]++;
  return result;
}
function escape(value, property = false) {
  const s = value.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
  return property ? s.replace(/:/g, "%3A").replace(/,/g, "%2C") : s;
}
function render(report, format2) {
  const { findings } = report;
  if (format2 === "json") return JSON.stringify(report, null, 2);
  const lines = findings.map((f) => {
    const where = f.line ? `${f.file}:${f.line}:${f.column}` : f.file;
    if (format2 === "github") {
      const level = f.severity === "info" ? "notice" : f.severity;
      const pos = f.line ? `,line=${f.line},col=${f.column}` : "";
      return `::${level} file=${escape(f.file, true)}${pos},title=${f.ruleId}::${escape(`${f.message} ${f.docs}`)}`;
    }
    return `${where} ${f.severity} ${f.ruleId} ${f.message}
  ${f.docs}`;
  });
  const c = tally(findings);
  return [...lines, `${c.error} errors, ${c.warning} warnings, ${c.info} info`].join("\n");
}
function run(argv) {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        format: { type: "string", default: "text" },
        "fail-on": { type: "string", default: "error" },
        "require-setup": { type: "boolean", default: false },
        help: { type: "boolean", default: false }
      }
    });
  } catch (error) {
    return { code: 2, output: `${error.message}
${USAGE}` };
  }
  const { values, positionals } = parsed;
  if (values.help) return { code: 0, output: USAGE };
  const failOn = values["fail-on"];
  if (!FORMATS.includes(values.format) || !Object.hasOwn(RANK, failOn) || positionals.length > 1) return { code: 2, output: USAGE };
  const report = check(positionals[0] ?? ".", values["require-setup"]);
  const failed = report.findings.some((f) => RANK[f.severity] >= RANK[failOn]);
  return { code: failed ? 1 : 0, output: render(report, values.format), report };
}

// src/action.ts
var input = (name) => process.env[`INPUT_${name.toUpperCase()}`] ?? "";
var args = [input("path") || ".", "--format", "github", "--fail-on", input("fail-on") || "error"];
if (input("require-setup") === "true") args.push("--require-setup");
try {
  const { code, output, report } = run(args);
  console.log(output);
  if (report) {
    const c = tally(report.findings);
    const outputs = { "setup-found": report.setupFound, "error-count": c.error, "warning-count": c.warning, "info-count": c.info };
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, Object.entries(outputs).map(([k, v]) => `${k}=${v}
`).join(""));
    const rows = report.findings.map((f) => `| ${f.severity} | \`${f.ruleId}\` | ${f.file}${f.line ? `:${f.line}` : ""} | ${f.message.replace(/\|/g, "\\|")} |`);
    const summary = ["## capy-doctor", "", `${c.error} errors, ${c.warning} warnings, ${c.info} info`, "", ...rows.length ? ["| Severity | Rule | Where | Finding |", "|---|---|---|---|", ...rows] : []].join("\n");
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}
`);
  }
  process.exitCode = code;
} catch (error) {
  console.log(`::error::capy-doctor: ${error.message.replace(/\r?\n/g, " ")}`);
  process.exitCode = 2;
}

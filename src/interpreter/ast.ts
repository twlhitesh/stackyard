// Syntax tree for HyperTalk scripts.

export type ChunkType = "char" | "word" | "item" | "line";

export type ObjKind = "button" | "field" | "card" | "background" | "stack";

export interface ObjRef {
  /** me, the target, this <kind>, or a lookup by name/number/id/ordinal */
  how: "me" | "target" | "this" | "name" | "number" | "id" | "ordinal";
  kind: ObjKind;
  /** for button/field: the layer ("card" default, "background" if written) */
  layer?: "card" | "background";
  value?: Expr; // name, number or id expression
  ordinal?: string; // first, last, next, prev, middle, any, second...
}

export interface ChunkSpec {
  type: ChunkType;
  /** number expression, or an ordinal word like "last" */
  from: Expr | string;
  to?: Expr;
}

export type Expr =
  | { k: "str"; v: string }
  | { k: "num"; v: string }
  | { k: "var"; name: string }
  | { k: "const"; name: string }
  | { k: "bin"; op: string; l: Expr; r: Expr; line: number }
  | { k: "un"; op: "-" | "not"; e: Expr; line: number }
  | { k: "call"; name: string; args: Expr[]; line: number }
  | { k: "chunk"; chunk: ChunkSpec; of: Expr }
  | { k: "count"; type: ChunkType; of: Expr }
  | { k: "countObj"; kind: ObjKind | "cards"; what: string }
  | { k: "obj"; ref: ObjRef; line: number }
  | { k: "prop"; name: string; of?: ObjRef; line: number }
  | { k: "fn"; name: string; arg?: Expr; line: number }
  /** there is a card "Help" / there is no button "Go" */
  | { k: "thereIs"; negate: boolean; ref: ObjRef; line: number }
  | { k: "msgbox" };

interface Pos {
  line: number;
  endLine: number;
}

export type Stmt = Pos &
  (
    | { k: "put"; value: Expr; prep?: "into" | "before" | "after"; dest?: Expr }
    | { k: "get"; e: Expr }
    | { k: "set"; prop: string; of?: ObjRef; value: Expr }
    | { k: "go"; target: GoTarget }
    | { k: "find"; text: Expr }
    | { k: "showhide"; show: boolean; ref: ObjRef }
    | { k: "answer"; text: Expr; buttons: Expr[] }
    | { k: "ask"; text: Expr; dflt?: Expr }
    | { k: "beep"; times?: Expr }
    | { k: "play"; sound: Expr }
    | { k: "visual"; words: string }
    | { k: "wait"; amount?: Expr; unit: "seconds" | "ticks"; cond?: { until: boolean; e: Expr } }
    | { k: "arith"; op: "add" | "subtract" | "multiply" | "divide"; value: Expr; dest: Expr }
    | { k: "send"; message: Expr; to: ObjRef }
    | { k: "pass"; name: string }
    | { k: "exit"; what: string }
    | { k: "nextRepeat" }
    | { k: "global"; names: string[] }
    | { k: "return"; e?: Expr }
    | { k: "lock" }
    | { k: "unlock"; effect?: string }
    | { k: "if"; cond: Expr; then: Stmt[]; else?: Stmt[]; elseLine?: number }
    | { k: "repeat"; form: RepeatForm; body: Stmt[] }
    | { k: "callCmd"; name: string; args: Expr[] }
    /** delete line 2 of field "List": the chunk and its delimiter go */
    | { k: "delete"; chunk: Extract<Expr, { k: "chunk" }> }
    /** sort [lines|items] of <container> [ascending|descending] [text|numeric] */
    | { k: "sort"; type: "line" | "item"; container: Expr; descending: boolean; numeric: boolean }
    /** push card remembers this card; pop card goes back to the last one remembered */
    | { k: "push" }
    | { k: "pop" }
  );

export type GoTarget =
  | { how: "back" }
  | { how: "pos"; which: "next" | "prev" | "first" | "last" }
  | { how: "card"; by: "number" | "name" | "id"; value: Expr };

export type RepeatForm =
  | { t: "forever" }
  | { t: "times"; n: Expr }
  | { t: "while"; cond: Expr }
  | { t: "until"; cond: Expr }
  | { t: "with"; v: string; from: Expr; to: Expr; down: boolean };

export interface Handler {
  kind: "on" | "function";
  name: string;
  params: string[];
  body: Stmt[];
  line: number;
  endLine: number;
}

export interface Script {
  handlers: Handler[];
  commentLines: Set<number>;
  /** map: 1-based line -> indent level, computed by the parser for the Formatter */
  indent: Map<number, number>;
  lineCount: number;
}

export interface SyntaxError_ {
  line: number;
  column: number;
  message: string;
}

export type ParseResult = { ok: true; script: Script } | { ok: false; errors: SyntaxError_[] };

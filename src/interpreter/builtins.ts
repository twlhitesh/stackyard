// Built-in functions that need only their arguments.

import { arithNum, fmtNum, HyperTalkError, toNum } from "./values.js";

function numArg(name: string, v: string | undefined): number {
  const n = arithNum(v ?? "");
  if (n === undefined) throw new HyperTalkError(`\`${name}\` needs a number, but I got \`${(v ?? "").slice(0, 30)}\`.`);
  return n;
}

function numbers(name: string, args: string[]): number[] {
  // allow min(1,2,3) or min("1,2,3")
  const flat = args.length === 1 ? args[0]!.split(",") : args;
  return flat.filter((a) => a.trim() !== "").map((a) => numArg(name, a));
}

export const BUILTIN_NAMES = ["random", "round", "trunc", "abs", "min", "max", "average", "sum", "sqrt", "exp", "ln", "sin", "cos", "tan", "atan", "length", "offset", "trim", "lowercase", "uppercase", "format", "$isa", "$isanot"];

/** Returns the result text, or undefined when `name` is not a built-in function. */
export function callBuiltin(name: string, args: string[]): string | undefined {
  switch (name.toLowerCase()) {
    case "random": {
      const n = Math.floor(numArg(name, args[0]));
      if (n < 1) throw new HyperTalkError("`random` needs a number of 1 or more, like `random(6)`.");
      return String(1 + Math.floor(Math.random() * n));
    }
    case "round": {
      const x = numArg(name, args[0]);
      return fmtNum(x < 0 ? -Math.round(-x) : Math.round(x));
    }
    case "trunc":
      return fmtNum(Math.trunc(numArg(name, args[0])));
    case "abs":
      return fmtNum(Math.abs(numArg(name, args[0])));
    case "sqrt": {
      const x = numArg(name, args[0]);
      if (x < 0) throw new HyperTalkError("I can't take the square root of a negative number.");
      return fmtNum(Math.sqrt(x));
    }
    case "exp":
      return fmtNum(Math.exp(numArg(name, args[0])));
    case "ln": {
      const x = numArg(name, args[0]);
      if (x <= 0) throw new HyperTalkError("`ln` needs a number above zero.");
      return fmtNum(Math.log(x));
    }
    case "sin":
      return fmtNum(Math.sin(numArg(name, args[0])));
    case "cos":
      return fmtNum(Math.cos(numArg(name, args[0])));
    case "tan":
      return fmtNum(Math.tan(numArg(name, args[0])));
    case "atan":
      return fmtNum(Math.atan(numArg(name, args[0])));
    case "min": {
      const ns = numbers(name, args);
      return ns.length ? fmtNum(Math.min(...ns)) : "";
    }
    case "max": {
      const ns = numbers(name, args);
      return ns.length ? fmtNum(Math.max(...ns)) : "";
    }
    case "sum": {
      const ns = numbers(name, args);
      return fmtNum(ns.reduce((a, b) => a + b, 0));
    }
    case "average": {
      const ns = numbers(name, args);
      return ns.length ? fmtNum(ns.reduce((a, b) => a + b, 0) / ns.length) : "";
    }
    case "length":
      return String((args[0] ?? "").length);
    case "offset": {
      const at = (args[1] ?? "").toLowerCase().indexOf((args[0] ?? "").toLowerCase());
      return String(at + 1);
    }
    case "trim":
      return (args[0] ?? "").replace(/^\s+|\s+$/g, "");
    case "lowercase":
      return (args[0] ?? "").toLowerCase();
    case "uppercase":
      return (args[0] ?? "").toUpperCase();
    case "format": {
      // a number with a fixed number of digits after the point, like format(2.1, 2) = 2.10
      const places = Math.max(0, Math.min(8, Math.floor(args[1] === undefined || args[1] === "" ? 2 : numArg(name, args[1]))));
      return numArg(name, args[0]).toFixed(places);
    }
    case "$isa":
    case "$isanot": {
      const v = args[0] ?? "";
      const ty = (args[1] ?? "").toLowerCase();
      const n = toNum(v);
      const ok = ty === "number" ? n !== undefined : ty === "integer" ? n !== undefined && Number.isInteger(n) : ty === "logical" ? ["true", "false"].includes(v.trim().toLowerCase()) : false;
      return String(name.toLowerCase() === "$isa" ? ok : !ok);
    }
  }
  return undefined;
}

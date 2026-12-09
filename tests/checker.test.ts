import { describe, expect, it } from "vitest";
import { checkFinal, numMatch, parseNum, scoreFor } from "../src/client/checker";
import type { AnswerType } from "../src/client/types";

const P = (finalAnswer: string, answerType: AnswerType = "number", accept: string[] = []) => ({ finalAnswer, answerType, accept });

describe("parseNum", () => {
  it("parses integers, decimals, negatives", () => {
    expect(parseNum("42")).toBe(42);
    expect(parseNum("0.315")).toBe(0.315);
    expect(parseNum(".5")).toBe(0.5);
    expect(parseNum("-70")).toBe(-70);
  });
  it("handles unicode minus and en dash", () => {
    expect(parseNum("−70")).toBe(-70);
    expect(parseNum("–40")).toBe(-40);
  });
  it("parses fractions and mixed numbers", () => {
    expect(parseNum("14/3")).toBeCloseTo(14 / 3, 12);
    expect(parseNum("4 2/3")).toBeCloseTo(14 / 3, 12);
    expect(parseNum("-1 1/2")).toBe(-1.5);
    expect(parseNum("1 / 4")).toBe(0.25);
  });
  it("strips thousands separators, dollar signs and units", () => {
    expect(parseNum("1,250")).toBe(1250);
    expect(parseNum("4,555,552")).toBe(4555552);
    expect(parseNum("$12.50")).toBe(12.5);
    expect(parseNum("540 mL")).toBe(540);
  });
  it("returns null for non-numbers", () => {
    expect(parseNum("")).toBeNull();
    expect(parseNum("five")).toBeNull();
    expect(parseNum("-")).toBeNull();
    expect(parseNum("3/0")).toBe(3); // division by zero falls through to the leading number
  });
});

describe("checkFinal", () => {
  it("returns null for explain/writing or no final answer", () => {
    expect(checkFinal(P("", "number"), "3")).toBeNull();
    expect(checkFinal(P("5", "explain"), "5")).toBeNull();
    expect(checkFinal(P("5", "writing"), "5")).toBeNull();
  });
  it("rejects blank answers", () => {
    expect(checkFinal(P("5"), "  ")).toBe(false);
  });
  it("accepts equivalent numbers", () => {
    expect(checkFinal(P("1250"), "1,250")).toBe(true);
    expect(checkFinal(P("12.5"), "$12.50")).toBe(true);
    expect(checkFinal(P("-70"), "−70")).toBe(true);
    expect(checkFinal(P("1.5"), "3/2")).toBe(true);
    expect(checkFinal(P("1.5"), "1 1/2")).toBe(true);
    expect(checkFinal(P("10"), "10 cups")).toBe(true);
  });
  it("accepts fractions, mixed numbers and rounded decimals for fraction targets", () => {
    const pr = P("14/3", "short", ["4 2/3"]);
    expect(checkFinal(pr, "14/3")).toBe(true);
    expect(checkFinal(pr, "4 2/3")).toBe(true);
    expect(checkFinal(pr, "28/6")).toBe(true);
    expect(checkFinal(pr, "4.67")).toBe(true);
    expect(checkFinal(pr, "4.667")).toBe(true);
    expect(checkFinal(pr, "4.7")).toBe(false); // one decimal place is not enough
    expect(checkFinal(pr, "4.66")).toBe(false); // wrongly rounded
  });
  it("does not accept rounded decimals when the target is a decimal", () => {
    expect(checkFinal(P("0.315"), "0.32")).toBe(false);
    expect(checkFinal(P("230.52"), "230.5")).toBe(false);
  });
  it("matches words via accept[] and normalized text", () => {
    expect(checkFinal(P("4", "number", ["four"]), "Four")).toBe(true);
    expect(checkFinal(P("Liam", "short"), "liam.")).toBe(true);
    expect(checkFinal(P("Liam", "short"), "Noah")).toBe(false);
  });
  it("rejects wrong answers", () => {
    expect(checkFinal(P("64"), "68")).toBe(false);
    expect(checkFinal(P("10"), "ten")).toBe(false);
    expect(checkFinal(P("-40"), "40")).toBe(false);
    expect(checkFinal(P("1/4", "short", ["0.25", "25%"]), "0.2")).toBe(false);
  });
  it("does not accept ±1 on large integers", () => {
    expect(checkFinal(P("4555552"), "4555551")).toBe(false);
    expect(checkFinal(P("4555552"), "4555553")).toBe(false);
    expect(checkFinal(P("501379"), "501380")).toBe(false);
    expect(checkFinal(P("1000000000"), "1000000001")).toBe(false);
    expect(checkFinal(P("4555552"), "4,555,552")).toBe(true);
  });
});

describe("numMatch", () => {
  it("is false when either side is not a number", () => {
    expect(numMatch("x", null, "1", 1)).toBe(false);
  });
});

describe("scoreFor", () => {
  const problem = { rubric: ["a", "b", "c", "d"] };
  it("self-graded: rubric fraction", () => {
    expect(scoreFor({ problem, ticks: [true, true, false, false], correct: null, tries: 1 })).toBe(50);
  });
  it("wrong final: up to 30", () => {
    expect(scoreFor({ problem, ticks: [true, true, true, true], correct: false, tries: 2 })).toBe(30);
  });
  it("right final: 70 first try, 55 on retry, plus rubric", () => {
    expect(scoreFor({ problem, ticks: [true, true, true, true], correct: true, tries: 1 })).toBe(100);
    expect(scoreFor({ problem, ticks: [], correct: true, tries: 2 })).toBe(55);
  });
});

import { checkGuide } from "../src/client/checker";
describe("guide step answers", () => {
  it("accepts equivalent numbers and listed words", () => {
    expect(checkGuide({ ask: "?", answer: "3/8", accept: [] }, "0.375")).toBe(true);
    expect(checkGuide({ ask: "?", answer: "501379", accept: [] }, "501,379")).toBe(true);
    expect(checkGuide({ ask: "?", answer: "parallel", accept: ["in parallel"] }, "In parallel")).toBe(true);
    expect(checkGuide({ ask: "?", answer: "12", accept: [] }, "13")).toBe(false);
    expect(checkGuide({ ask: "Think about it" }, "")).toBe(true);
  });
});
describe("score with unlimited tries and steps", () => {
  const problem = { rubric: ["a", "b"] };
  it("costs a little per try and step, never below solving floor", () => {
    expect(scoreFor({ problem, ticks: [], correct: true, tries: 3 })).toBe(45);
    expect(scoreFor({ problem, ticks: [], correct: true, tries: 1, steps: 2 })).toBe(58);
    expect(scoreFor({ problem, ticks: [], correct: true, tries: 9, steps: 9 })).toBe(25);
  });
});

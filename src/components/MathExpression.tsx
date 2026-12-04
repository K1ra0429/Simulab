import Katex from "./Katex";
import { mathTextToLatex } from "../lib/mathDisplay";

type MathExpressionProps = {
  value: string;
  className?: string;
  display?: boolean;
};

export default function MathExpression({ value, className = "", display = false }: MathExpressionProps) {
  return (
    <Katex
      latex={mathTextToLatex(value)}
      display={display}
      className={`math-expression ${className}`.trim()}
    />
  );
}

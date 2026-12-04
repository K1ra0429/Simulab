/// <reference types="vite/client" />

type KatexOptions = {
  displayMode?: boolean;
  throwOnError?: boolean;
  strict?: boolean | string | "ignore";
  trust?: boolean;
  output?: "html" | "mathml" | "htmlAndMathml";
};

type KatexStatic = {
  renderToString(tex: string, options?: KatexOptions): string;
};

type MathfieldElementType = {
  fontsDirectory?: string | null;
  soundsDirectory?: string | null;
};

type MathVirtualKeyboardType = {
  visible: boolean;
  show(): void;
  hide(): void;
};

interface Window {
  katex?: KatexStatic;
  MathfieldElement?: MathfieldElementType;
  mathVirtualKeyboard?: MathVirtualKeyboardType;
  loadPyodide?: (options: { indexURL: string }) => Promise<any>;
}

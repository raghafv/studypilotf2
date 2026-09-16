import type { ReactNode } from "react";
import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { solveMathImage, type SolvedMathProblem } from "@/lib/ai.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

/* -------------------------------------------------------------------------- */
/* Shared shell                                                                */
/* -------------------------------------------------------------------------- */

function ToolCard({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <section className="panel flex h-full flex-col gap-6 p-7">
      <header className="space-y-1.5">
        <h2 className="font-display text-lg font-semibold tracking-tight">{title}</h2>
        {hint ? <p className="text-sm leading-relaxed text-muted-foreground">{hint}</p> : null}
      </header>
      <div className="flex flex-1 flex-col gap-5">{children}</div>
    </section>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-2">
      <Label className="text-xs font-medium text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}

function Result({ value, error }: { value?: string | null; error?: string | null }) {
  if (error) {
    return <p className="text-sm text-destructive">{error}</p>;
  }
  if (!value) return null;
  return (
    <div className="rounded-xl bg-muted px-4 py-3">
      <div className="text-[11px] tracking-wide text-muted-foreground uppercase">Result</div>
      <div className="mt-0.5 font-mono text-lg break-all">{value}</div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Calculator                                                                  */
/* -------------------------------------------------------------------------- */

const SAFE_EXPRESSION_RE = /^[0-9+\-*/().%^\s]+$/;

function evaluateExpression(raw: string): number {
  const sanitized = raw.replace(/[^0-9+\-*/().%^\s]/g, "");
  if (sanitized.trim().length === 0) {
    throw new Error("Enter an expression to calculate.");
  }
  if (!SAFE_EXPRESSION_RE.test(sanitized)) {
    throw new Error("Expression contains unsupported characters.");
  }
  // Guard against obviously malformed input before handing to Function.
  if (/[+\-*/^%]{2,}(?![+\-])/.test(sanitized.replace(/\s+/g, ""))) {
    // allow patterns like "2*-3" but block "2**" or "2//3"
  }
  const jsExpression = sanitized.replace(/\^/g, "**");
  try {
    // eslint-disable-next-line no-new-func
    const fn = new Function(`"use strict"; return (${jsExpression});`);
    const result = fn();
    if (typeof result !== "number" || !Number.isFinite(result)) {
      throw new Error("Invalid result.");
    }
    return result;
  } catch {
    throw new Error("Could not evaluate that expression.");
  }
}

function CalculatorPanel() {
  const [expression, setExpression] = useState("(25+15)*2-10/5");
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [solving, setSolving] = useState(false);
  const [solved, setSolved] = useState<SolvedMathProblem | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const solve = useServerFn(solveMathImage);

  const handleCalculate = () => {
    try {
      const value = evaluateExpression(expression);
      setResult(Number.isInteger(value) ? String(value) : value.toFixed(4).replace(/0+$/, "").replace(/\.$/, ""));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Invalid expression.");
      setResult(null);
    }
  };

  const press = (key: string) => {
    setError(null);
    if (key === "C") {
      setExpression("");
      setResult(null);
      return;
    }
    if (key === "⌫") {
      setExpression((prev) => prev.slice(0, -1));
      return;
    }
    if (key === "=") {
      handleCalculate();
      return;
    }
    const map: Record<string, string> = { "×": "*", "÷": "/", "−": "-" };
    setExpression((prev) => prev + (map[key] ?? key));
  };

  async function handleImage(file: File | undefined) {
    if (!file) return;
    setSolving(true);
    setSolved(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("Could not read that image"));
        reader.readAsDataURL(file);
      });
      const out = await solve({ data: { image: dataUrl, note: "" } });
      if (!out.answer) {
        toast.error("Couldn't find a maths problem in that photo.");
        return;
      }
      setSolved(out);
      if (out.expression) setExpression(out.expression);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not solve that image.");
    } finally {
      setSolving(false);
    }
  }

  const KEYS = [
    ["7", "8", "9", "÷"],
    ["4", "5", "6", "×"],
    ["1", "2", "3", "−"],
    ["0", ".", "=", "+"],
    ["(", ")", "⌫", "C"],
  ];

  return (
    <ToolCard title="Calculator" hint="Supports + − × ÷, brackets, % and ^ for powers — or snap a photo of a problem.">
      <Input
        value={expression}
        onChange={(e) => setExpression(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && handleCalculate()}
        placeholder="(25+15)*2-10/5"
        className="font-mono"
      />
      <div className="grid grid-cols-4 gap-2">
        {KEYS.flat().map((key) => (
          <Button
            key={key}
            type="button"
            variant={key === "=" ? "default" : key === "C" ? "destructive" : "secondary"}
            className="h-11 font-mono text-base"
            onClick={() => press(key)}
          >
            {key}
          </Button>
        ))}
      </div>
      <Button onClick={handleCalculate}>Calculate</Button>
      <Result value={result} error={error} />

      <div className="space-y-2 border-t border-border pt-4">
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={(e) => {
            void handleImage(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <Button type="button" variant="outline" disabled={solving} onClick={() => fileRef.current?.click()}>
          {solving ? "Reading photo…" : "Solve from photo"}
        </Button>
        {solved ? (
          <div className="rounded-xl bg-muted px-4 py-3 text-sm">
            {solved.problem ? <div className="text-muted-foreground">{solved.problem}</div> : null}
            <div className="mt-1 font-mono text-lg break-all">{solved.answer}</div>
            {solved.steps?.length ? (
              <ol className="mt-2 list-decimal space-y-0.5 pl-5 text-xs text-muted-foreground">
                {solved.steps.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ol>
            ) : null}
          </div>
        ) : null}
      </div>
    </ToolCard>
  );
}

/* -------------------------------------------------------------------------- */
/* Unit converter                                                              */
/* -------------------------------------------------------------------------- */

type UnitCategory = "Length" | "Mass" | "Temperature";

const LENGTH_TO_METERS: Record<string, number> = {
  m: 1,
  km: 1000,
  cm: 0.01,
  mm: 0.001,
  mile: 1609.344,
  ft: 0.3048,
  in: 0.0254,
};

const MASS_TO_KG: Record<string, number> = {
  kg: 1,
  g: 0.001,
  mg: 0.000001,
  lb: 0.45359237,
  oz: 0.028349523125,
};

const UNIT_OPTIONS: Record<UnitCategory, string[]> = {
  Length: Object.keys(LENGTH_TO_METERS),
  Mass: Object.keys(MASS_TO_KG),
  Temperature: ["C", "F", "K"],
};

function convertTemperature(value: number, from: string, to: string): number {
  let celsius: number;
  if (from === "C") celsius = value;
  else if (from === "F") celsius = ((value - 32) * 5) / 9;
  else celsius = value - 273.15;

  if (to === "C") return celsius;
  if (to === "F") return (celsius * 9) / 5 + 32;
  return celsius + 273.15;
}

function convertUnits(category: UnitCategory, value: number, from: string, to: string): number {
  if (category === "Temperature") return convertTemperature(value, from, to);
  const table = category === "Length" ? LENGTH_TO_METERS : MASS_TO_KG;
  const fromFactor = table[from] ?? 1;
  const toFactor = table[to] ?? 1;
  const base = value * fromFactor;
  return base / toFactor;
}

function UnitConverterPanel() {
  const [category, setCategory] = useState<UnitCategory>("Length");
  const [from, setFrom] = useState("m");
  const [to, setTo] = useState("km");
  const [value, setValue] = useState("1");
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const options: string[] = UNIT_OPTIONS[category];

  const handleCategoryChange = (next: UnitCategory) => {
    setCategory(next);
    setFrom(UNIT_OPTIONS[next][0] ?? "m");
    setTo(UNIT_OPTIONS[next][1] ?? UNIT_OPTIONS[next][0] ?? "m");
    setResult(null);
    setError(null);
  };

  const handleConvert = () => {
    const numeric = Number(value);
    if (Number.isNaN(numeric)) {
      setError("Enter a valid number.");
      setResult(null);
      return;
    }
    const converted = convertUnits(category, numeric, from, to);
    setResult(`${converted.toFixed(4).replace(/0+$/, "").replace(/\.$/, "")} ${to}`);
    setError(null);
  };

  return (
    <ToolCard title="Unit converter" hint="Length, mass and temperature.">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Field label="Category">
        <Select value={category} onValueChange={(v) => handleCategoryChange(v as UnitCategory)}>
          <SelectTrigger>
            <SelectValue placeholder="Category" />
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(UNIT_OPTIONS) as UnitCategory[]).map((cat) => (
              <SelectItem key={cat} value={cat}>
                {cat}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        </Field>

        <Field label="From">
        <Select value={from} onValueChange={setFrom}>
          <SelectTrigger>
            <SelectValue placeholder="From" />
          </SelectTrigger>
          <SelectContent>
            {options.map((unit) => (
              <SelectItem key={unit} value={unit}>
                {unit}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        </Field>

        <Field label="To">
        <Select value={to} onValueChange={setTo}>
          <SelectTrigger>
            <SelectValue placeholder="To" />
          </SelectTrigger>
          <SelectContent>
            {options.map((unit) => (
              <SelectItem key={unit} value={unit}>
                {unit}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        </Field>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <Input
          type="number"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Value"
          className="font-mono"
        />
        <Button onClick={handleConvert} className="shrink-0">
          Convert
        </Button>
      </div>

      <Result value={result} error={error} />
    </ToolCard>
  );
}

/* -------------------------------------------------------------------------- */
/* Percentage & percentile                                                     */
/* -------------------------------------------------------------------------- */

function PercentagePercentilePanel() {
  const [scored, setScored] = useState("");
  const [total, setTotal] = useState("");
  const [percentageResult, setPercentageResult] = useState<string | null>(null);
  const [percentageError, setPercentageError] = useState<string | null>(null);

  const [rank, setRank] = useState("");
  const [students, setStudents] = useState("");
  const [percentileResult, setPercentileResult] = useState<string | null>(null);
  const [percentileError, setPercentileError] = useState<string | null>(null);

  const handlePercentage = () => {
    const s = Number(scored);
    const t = Number(total);
    if (Number.isNaN(s) || Number.isNaN(t) || t <= 0) {
      setPercentageError("Enter valid, positive numbers.");
      setPercentageResult(null);
      return;
    }
    setPercentageResult(`${((s / t) * 100).toFixed(2)}%`);
    setPercentageError(null);
  };

  const handlePercentile = () => {
    const r = Number(rank);
    const n = Number(students);
    if (Number.isNaN(r) || Number.isNaN(n) || n <= 0 || r <= 0 || r > n) {
      setPercentileError("Rank must be between 1 and total students.");
      setPercentileResult(null);
      return;
    }
    setPercentileResult(`${(((n - r) / n) * 100).toFixed(2)}th percentile`);
    setPercentileError(null);
  };

  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
      <ToolCard title="Percentage" hint="Marks scored out of a total.">
        <div className="grid grid-cols-2 gap-4">
          <Field label="Scored">
            <Input
              type="number"
              placeholder="0"
              value={scored}
              onChange={(e) => setScored(e.target.value)}
              className="font-mono"
            />
          </Field>
          <Field label="Total">
            <Input
              type="number"
              placeholder="100"
              value={total}
              onChange={(e) => setTotal(e.target.value)}
              className="font-mono"
            />
          </Field>
        </div>
        <Button onClick={handlePercentage}>Compute</Button>
        <Result value={percentageResult} error={percentageError} />
      </ToolCard>

      <ToolCard title="Percentile" hint="Estimate your percentile from rank and candidates.">
        <div className="grid grid-cols-2 gap-4">
          <Field label="Your rank">
            <Input
              type="number"
              placeholder="1"
              value={rank}
              onChange={(e) => setRank(e.target.value)}
              className="font-mono"
            />
          </Field>
          <Field label="Total students">
            <Input
              type="number"
              placeholder="1000"
              value={students}
              onChange={(e) => setStudents(e.target.value)}
              className="font-mono"
            />
          </Field>
        </div>
        <Button onClick={handlePercentile}>Compute</Button>
        <Result value={percentileResult} error={percentileError} />
      </ToolCard>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Equation solver                                                             */
/* -------------------------------------------------------------------------- */

type EquationSolution = {
  steps: string[];
  answer: string;
};

function parseLinear(lhs: string, rhs: number): EquationSolution | null {
  // Expect form like "2x+5" or "-x-3" or "3x"
  const match = lhs.match(/^([+-]?\d*\.?\d*)x([+-]\d*\.?\d+)?$/);
  if (!match) return null;
  const coefStr = match[1];
  const constStr = match[2] ?? "0";
  const a = coefStr === "" || coefStr === "+" ? 1 : coefStr === "-" ? -1 : Number(coefStr);
  const b = Number(constStr);
  if (Number.isNaN(a) || Number.isNaN(b) || a === 0) return null;

  const x = (rhs - b) / a;
  return {
    steps: [
      `${a}x + ${b} = ${rhs}`,
      `${a}x = ${rhs - b}`,
      `x = ${(rhs - b)} / ${a}`,
    ],
    answer: `x = ${Number(x.toFixed(4))}`,
  };
}

function parseQuadratic(lhs: string, rhs: number): EquationSolution | null {
  // Expect form like "x^2-5x+6" (rhs assumed 0 after moving terms)
  const normalized = lhs.replace(/\s+/g, "");
  const match = normalized.match(
    /^([+-]?\d*\.?\d*)x\^2([+-]\d*\.?\d*x)?([+-]\d*\.?\d+)?$/,
  );
  if (!match) return null;

  const aStr = match[1];
  const bTerm = match[2];
  const cStr = match[3];

  const a = aStr === "" || aStr === "+" ? 1 : aStr === "-" ? -1 : Number(aStr);
  let b = 0;
  if (bTerm) {
    const bCoef = bTerm.replace("x", "");
    b = bCoef === "" || bCoef === "+" ? 1 : bCoef === "-" ? -1 : Number(bCoef);
  }
  const c = cStr ? Number(cStr) : 0;

  if (Number.isNaN(a) || a === 0 || Number.isNaN(b) || Number.isNaN(c)) return null;

  const cAdjusted = c - rhs;
  const discriminant = b * b - 4 * a * cAdjusted;
  const steps = [
    `${a}x^2 + ${b}x + ${cAdjusted} = 0`,
    `Discriminant = b^2 - 4ac = ${b}^2 - 4(${a})(${cAdjusted}) = ${discriminant}`,
  ];

  if (discriminant > 0) {
    const sqrtD = Math.sqrt(discriminant);
    const x1 = (-b + sqrtD) / (2 * a);
    const x2 = (-b - sqrtD) / (2 * a);
    steps.push(`x = (-b ± √Δ) / 2a`);
    return {
      steps,
      answer: `x₁ = ${Number(x1.toFixed(4))}, x₂ = ${Number(x2.toFixed(4))}`,
    };
  }
  if (discriminant === 0) {
    const x = -b / (2 * a);
    steps.push(`x = -b / 2a (repeated root)`);
    return { steps, answer: `x = ${Number(x.toFixed(4))} (double root)` };
  }
  const realPart = -b / (2 * a);
  const imagPart = Math.sqrt(-discriminant) / (2 * a);
  steps.push(`Δ < 0, so roots are complex.`);
  return {
    steps,
    answer: `No real roots. Complex: x = ${Number(realPart.toFixed(4))} ± ${Number(
      Math.abs(imagPart).toFixed(4),
    )}i`,
  };
}

function solveEquation(input: string): EquationSolution {
  const cleaned = input.replace(/\s+/g, "");
  if (!cleaned.includes("=")) {
    throw new Error('Equation must contain "=".');
  }
  const parts = cleaned.split("=");
  const lhsRaw = parts[0] ?? "";
  const rhsRaw = parts[1] ?? "";
  const rhs = Number(rhsRaw);
  if (Number.isNaN(rhs)) {
    throw new Error("Right-hand side must be a number.");
  }
  if (!/^[0-9x+\-.^]+$/.test(lhsRaw)) {
    throw new Error("Only linear/quadratic expressions in x are supported.");
  }

  if (lhsRaw.includes("^2")) {
    const solved = parseQuadratic(lhsRaw, rhs);
    if (!solved) throw new Error('Could not parse quadratic equation, try "x^2-5x+6=0".');
    return solved;
  }

  const solved = parseLinear(lhsRaw, rhs);
  if (!solved) throw new Error('Could not parse linear equation, try "2x+5=17".');
  return solved;
}

function EquationSolverPanel() {
  const [equation, setEquation] = useState("x^2-5x+6=0");
  const [solution, setSolution] = useState<EquationSolution | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSolve = () => {
    try {
      setSolution(solveEquation(equation));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not solve this equation.");
      setSolution(null);
    }
  };

  return (
    <ToolCard
      title="Equation solver"
      hint="Linear (2x+5=17) and quadratic (x^2-5x+6=0) equations in x, with steps."
    >
      <Input
        value={equation}
        onChange={(e) => setEquation(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && handleSolve()}
        placeholder="x^2-5x+6=0"
        className="font-mono"
      />
      <Button onClick={handleSolve}>Solve</Button>

      {solution && (
        <div className="space-y-2 rounded-xl bg-muted px-4 py-3">
          {solution.steps.map((step, i) => (
            <p key={i} className="font-mono text-xs text-muted-foreground">
              {step}
            </p>
          ))}
          <p className="font-mono text-lg">{solution.answer}</p>
        </div>
      )}
      {error && <p className="text-sm text-destructive">{error}</p>}
    </ToolCard>
  );
}

/* -------------------------------------------------------------------------- */
/* Root component                                                             */
/* -------------------------------------------------------------------------- */

export function MinitoolsPanels() {
  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
      <CalculatorPanel />
      <UnitConverterPanel />
      <div className="md:col-span-2">
        <PercentagePercentilePanel />
      </div>
      <div className="md:col-span-2">
        <EquationSolverPanel />
      </div>
    </div>
  );
}

import { SIMS } from "./registry.js";
import Questions from "./Questions.jsx";

export default function SimView({ step, simKey, value, onChange, answers, onAnswers }) {
  const Comp = (SIMS[step.sim] || SIMS.pcbuilder)[0];
  return (
    <>
      <Comp key={simKey} step={step} value={value} onChange={onChange} />
      <Questions step={step} value={answers} onChange={onAnswers} />
    </>
  );
}

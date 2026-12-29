// Findings and probes in plain words, the same on the page and on the command line.
import type { Probe } from '../ink/renderer.ts';
import type { Report } from '../model/check.ts';

export const problems = (report: Report) => report.findings.map((f) => `${f.level}  ${f.at}  ${f.message}  [${f.code}]`);

export function explain({ part, position, normal, tone, inShadow, recess, line }: Probe) {
  const list = (v?: number[]) => v?.map((n) => n.toFixed(3)).join(', ');
  return [
    part ? `part    ${part.name}, made by ${part.source}` : 'part    none: bare paper',
    ...(part ? [`place   ${list(position)}`, `faces   ${list(normal)}`, `tone    ${(tone * 100).toFixed(0)}%${inShadow ? ', in shadow' : ', lit'}${recess > 0.05 ? `, recess ${recess.toFixed(2)}` : ''}`] : []),
    line ? `line    ${line.kind} of ${line.part.name}, ${line.mm.toFixed(2)} mm wide` : 'line    none',
  ];
}

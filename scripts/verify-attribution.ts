import * as path from 'path';
import * as fs from 'fs';
import * as XLSX from 'xlsx';
import { AttributionEngine } from '../src/engine/attributionEngine';
import { loadCategoryConfig } from '../src/engine/categoryMap';

// Load HIS
const hisData = XLSX.readFile(path.join(__dirname, '..', 'data', 'his_summary_sample.xlsx'));
const hisSheet = hisData.Sheets[hisData.SheetNames[0]];
const his = XLSX.utils.sheet_to_json(hisSheet) as any[];
console.log('HIS records:', his.length);

// Load MR
const mrCsv = fs.readFileSync(path.join(__dirname, '..', 'data', 'mr_sample.csv'), 'utf-8');
const mrLines = mrCsv.trim().split('\n');
const mrHeaders: string[] = mrLines[0].split(',');
const mr: any[] = mrLines.slice(1).map((line: string) => {
  const vals = line.split(',');
  const obj: any = {};
  mrHeaders.forEach((h: string, i: number) => {
    const v = vals[i];
    obj[h] = h === '总费用' || h === '住院天数' || h === '出院人次' ? parseFloat(v) : v;
  });
  return obj;
});
console.log('MR records:', mr.length);

// Load billing
const billing = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'billing_sample.json'), 'utf-8'));
console.log('Billing records:', billing.length);

const engine = new AttributionEngine({
  basePeriod: '2024-01',
  reportPeriod: '2024-02',
  categoryConfig: loadCategoryConfig(),
}, his);

for (const deptName of ['心内科', '呼吸内科', '消化内科']) {
  const result = engine.compute(deptName, mr, billing);
  console.log('\n科室:', deptName);
  console.log('  均次费用变化:', result.baseAvgCost.toFixed(2), '->', result.reportAvgCost.toFixed(2), '(+' + result.totalChange.toFixed(2) + ')');
  console.log('  验证误差:', result.validationError.toFixed(4));
  for (const f of result.factors) {
    console.log('  ', f.factorName + ':', f.contribution.toFixed(2), '(' + f.percentOfTotal.toFixed(1) + '%)', f.trend === 'increase' ? '↑' : '↓');
  }
}
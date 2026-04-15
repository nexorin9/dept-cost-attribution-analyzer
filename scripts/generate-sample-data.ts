/**
 * 生成示例合成数据集
 * 用于验证归因分析逻辑
 *
 * 运行: npx ts-node scripts/generate-sample-data.ts
 */

import * as fs from 'fs';
import * as path from 'path';
import * as XLSX from 'xlsx';

// ============ 配置 ============
const DEPTS = [
  { code: 'D001', name: '心内科' },
  { code: 'D002', name: '呼吸内科' },
  { code: 'D003', name: '消化内科' },
];

const DRGS = [
  { code: 'DRG-001', name: '急性心肌梗死' },
  { code: 'DRG-002', name: '心力衰竭' },
  { code: 'DRG-003', name: '心律失常' },
  { code: 'DRG-004', name: '高血压' },
  { code: 'DRG-005', name: '冠脉介入' },
];

const BASE_PERIOD = '2024-01';
const REPORT_PERIOD = '2024-02';

// 费用分类配置（与 categoryMap.ts 的 DEFAULT_CATEGORY_CONFIG 一致）
const CATEGORY_CONFIG = [
  { code: 'YP001', name: '西药费', factor: 'drug' },
  { code: 'YP002', name: '中成药费', factor: 'drug' },
  { code: 'HC001', name: '耗材费', factor: 'consumable' },
  { code: 'HC002', name: '介入材料费', factor: 'consumable' },
  { code: 'OP001', name: '手术费', factor: 'operation' },
  { code: 'OP002', name: '麻醉费', factor: 'operation' },
  { code: 'EX001', name: '检查费', factor: 'examination' },
  { code: 'EX002', name: '检验费', factor: 'examination' },
  { code: 'BN001', name: '床位费', factor: 'bed_nursing' },
  { code: 'BN002', name: '护理费', factor: 'bed_nursing' },
  { code: 'OT001', name: '其他费', factor: 'other' },
];

// 每个病组的费用结构比例（drug, consumable, operation, examination, bed_nursing, other）
const DRG_COST_STRUCTURE: Record<string, number[]> = {
  'DRG-001': [0.35, 0.20, 0.15, 0.15, 0.10, 0.05], // 急性心肌梗死：药品+耗材高
  'DRG-002': [0.30, 0.15, 0.10, 0.25, 0.15, 0.05], // 心力衰竭：检查多
  'DRG-003': [0.25, 0.10, 0.20, 0.25, 0.15, 0.05], // 心律失常：操作+检查多
  'DRG-004': [0.30, 0.10, 0.05, 0.30, 0.20, 0.05], // 高血压：检查+床位多
  'DRG-005': [0.20, 0.40, 0.20, 0.10, 0.08, 0.02], // 冠脉介入：耗材最高
};

// ============ 数据生成函数 ============

function generateMrRecords(): object[] {
  const records: object[] = [];
  const casesPerDept = 20; // 每个科室每期20人次

  for (const dept of DEPTS) {
    for (let i = 0; i < casesPerDept; i++) {
      // 基期 2024-01
      const drg = DRGS[i % DRGS.length];
      const baseCost = 10000 + (i % 3) * 200; // 10000, 10200, 10400 循环
      const baseDischargeDate = `${BASE_PERIOD}-${String(10 + (i % 15)).padStart(2, '0')}`;
      const baseAdmissionDate = `${BASE_PERIOD}-${String(5 + (i % 15)).padStart(2, '0')}`;
      records.push({
        '科室代码': dept.code,
        '科室': dept.name,
        '住院号': `${dept.code}P${String(i + 1).padStart(3, '0')}`,
        '出院日期': baseDischargeDate,
        '入院日期': baseAdmissionDate,
        '病组代码': drg.code,
        '病组': drg.name,
        '主诊断代码': 'I21.900',
        '主诊断': drg.name,
        '总费用': baseCost,
        '住院天数': 5 + (i % 10),
        '出院人次': 1,
      });

      // 报告期 2024-02
      const reportCost = 11000 + (i % 3) * 220; // 11000, 11220, 11440 循环
      const reportDischargeDate = `${REPORT_PERIOD}-${String(10 + (i % 15)).padStart(2, '0')}`;
      const reportAdmissionDate = `${REPORT_PERIOD}-${String(5 + (i % 15)).padStart(2, '0')}`;
      records.push({
        '科室代码': dept.code,
        '科室': dept.name,
        '住院号': `${dept.code}P${String(i + 1 + casesPerDept).padStart(3, '0')}`,
        '出院日期': reportDischargeDate,
        '入院日期': reportAdmissionDate,
        '病组代码': drg.code,
        '病组': drg.name,
        '主诊断代码': 'I21.900',
        '主诊断': drg.name,
        '总费用': reportCost,
        '住院天数': 5 + (i % 10),
        '出院人次': 1,
      });
    }
  }
  return records;
}

function generateBillingItems(): object[] {
  const items: object[] = [];
  const casesPerDept = 20;

  for (const dept of DEPTS) {
    for (let i = 0; i < casesPerDept; i++) {
      const basePatientId = `${dept.code}P${String(i + 1).padStart(3, '0')}`;
      const reportPatientId = `${dept.code}P${String(i + 1 + casesPerDept).padStart(3, '0')}`;
      const drg = DRGS[i % DRGS.length];
      const structure = DRG_COST_STRUCTURE[drg.code];

      const baseCost = 10000 + (i % 3) * 200;
      const reportCost = 11000 + (i % 3) * 220;

      // 基期计费明细
      const baseBillingDate = `${BASE_PERIOD}-${String(10 + (i % 15)).padStart(2, '0')}`;
      items.push(...generateBillingForCase(
        basePatientId, dept, drg, structure, baseCost, baseBillingDate, BASE_PERIOD
      ));

      // 报告期计费明细
      const reportBillingDate = `${REPORT_PERIOD}-${String(10 + (i % 15)).padStart(2, '0')}`;
      items.push(...generateBillingForCase(
        reportPatientId, dept, drg, structure, reportCost, reportBillingDate, REPORT_PERIOD
      ));
    }
  }
  return items;
}

function generateBillingForCase(
  patientId: string,
  dept: { code: string; name: string },
  drg: { code: string; name: string },
  structure: number[],
  totalCost: number,
  billingDate: string,
  period: string
): object[] {
  const [drug, consumable, operation, examination, bedNursing, other] = structure;

  // 计算各项金额（使用截断而非四舍五入以避免累积误差）
  const yp001 = Math.floor(totalCost * drug * 0.7);
  const yp002 = Math.floor(totalCost * drug * 0.3);
  const hc001 = Math.floor(totalCost * consumable * 0.6);
  const hc002 = Math.floor(totalCost * consumable * 0.4);
  const op001 = Math.floor(totalCost * operation * 0.7);
  const op002 = Math.floor(totalCost * operation * 0.3);
  const ex001 = Math.floor(totalCost * examination * 0.5);
  const ex002 = Math.floor(totalCost * examination * 0.5);
  const bn001 = Math.floor(totalCost * bedNursing * 0.5);
  const bn002 = Math.floor(totalCost * bedNursing * 0.5);
  const ot001 = totalCost - yp001 - yp002 - hc001 - hc002 - op001 - op002 - ex001 - ex002 - bn001 - bn002;

  const items: object[] = [
    { '科室代码': dept.code, '科室': dept.name, '住院号': patientId, '病组代码': drg.code, '费用大类代码': 'YP001', '费用大类': '西药费', '项目代码': 'YP001-I001', '项目名称': '西药费明细', '数量': 1, '单价': yp001, '金额': yp001, '计费日期': billingDate, '期间': period },
    { '科室代码': dept.code, '科室': dept.name, '住院号': patientId, '病组代码': drg.code, '费用大类代码': 'YP002', '费用大类': '中成药费', '项目代码': 'YP002-I001', '项目名称': '中成药费明细', '数量': 1, '单价': yp002, '金额': yp002, '计费日期': billingDate, '期间': period },
    { '科室代码': dept.code, '科室': dept.name, '住院号': patientId, '病组代码': drg.code, '费用大类代码': 'HC001', '费用大类': '耗材费', '项目代码': 'HC001-I001', '项目名称': '耗材费明细', '数量': 1, '单价': hc001, '金额': hc001, '计费日期': billingDate, '期间': period },
    { '科室代码': dept.code, '科室': dept.name, '住院号': patientId, '病组代码': drg.code, '费用大类代码': 'HC002', '费用大类': '介入材料费', '项目代码': 'HC002-I001', '项目名称': '介入材料费明细', '数量': 1, '单价': hc002, '金额': hc002, '计费日期': billingDate, '期间': period },
    { '科室代码': dept.code, '科室': dept.name, '住院号': patientId, '病组代码': drg.code, '费用大类代码': 'OP001', '费用大类': '手术费', '项目代码': 'OP001-I001', '项目名称': '手术费明细', '数量': 1, '单价': op001, '金额': op001, '计费日期': billingDate, '期间': period },
    { '科室代码': dept.code, '科室': dept.name, '住院号': patientId, '病组代码': drg.code, '费用大类代码': 'OP002', '费用大类': '麻醉费', '项目代码': 'OP002-I001', '项目名称': '麻醉费明细', '数量': 1, '单价': op002, '金额': op002, '计费日期': billingDate, '期间': period },
    { '科室代码': dept.code, '科室': dept.name, '住院号': patientId, '病组代码': drg.code, '费用大类代码': 'EX001', '费用大类': '检查费', '项目代码': 'EX001-I001', '项目名称': '检查费明细', '数量': 1, '单价': ex001, '金额': ex001, '计费日期': billingDate, '期间': period },
    { '科室代码': dept.code, '科室': dept.name, '住院号': patientId, '病组代码': drg.code, '费用大类代码': 'EX002', '费用大类': '检验费', '项目代码': 'EX002-I001', '项目名称': '检验费明细', '数量': 1, '单价': ex002, '金额': ex002, '计费日期': billingDate, '期间': period },
    { '科室代码': dept.code, '科室': dept.name, '住院号': patientId, '病组代码': drg.code, '费用大类代码': 'BN001', '费用大类': '床位费', '项目代码': 'BN001-I001', '项目名称': '床位费明细', '数量': 1, '单价': bn001, '金额': bn001, '计费日期': billingDate, '期间': period },
    { '科室代码': dept.code, '科室': dept.name, '住院号': patientId, '病组代码': drg.code, '费用大类代码': 'BN002', '费用大类': '护理费', '项目代码': 'BN002-I001', '项目名称': '护理费明细', '数量': 1, '单价': bn002, '金额': bn002, '计费日期': billingDate, '期间': period },
    { '科室代码': dept.code, '科室': dept.name, '住院号': patientId, '病组代码': drg.code, '费用大类代码': 'OT001', '费用大类': '其他费', '项目代码': 'OT001-I001', '项目名称': '其他费明细', '数量': 1, '单价': ot001, '金额': ot001, '计费日期': billingDate, '期间': period },
  ];

  return items;
}

function generateHisSummary(mrRecords: object[]): object[] {
  const summaries: object[] = [];

  for (const dept of DEPTS) {
    for (const period of [BASE_PERIOD, REPORT_PERIOD]) {
      const periodRecords = mrRecords.filter((r: any) =>
        r['科室代码'] === dept.code && r['出院日期'].startsWith(period)
      );
      const totalCost = periodRecords.reduce((sum: number, r: any) => sum + r['总费用'], 0);
      const dischargeCount = periodRecords.reduce((sum: number, r: any) => sum + r['出院人次'], 0);
      const avgCostPerVisit = dischargeCount > 0 ? totalCost / dischargeCount : 0;

      summaries.push({
        '科室代码': dept.code,
        '科室': dept.name,
        '期间': period,
        '类型': 'end',
        '出院人次': dischargeCount,
        '总费用': totalCost,
        '均次费用': avgCostPerVisit,
      });
    }
  }

  return summaries;
}

// ============ 主程序 ============

const dataDir = path.join(__dirname, '..', 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

// 生成病案首页 CSV
const mrRecords = generateMrRecords();
const mrCsvLines = [
  '科室代码,科室,住院号,出院日期,入院日期,病组代码,病组,主诊断代码,主诊断,总费用,住院天数,出院人次',
  ...mrRecords.map((r: any) =>
    `${r['科室代码']},${r['科室']},${r['住院号']},${r['出院日期']},${r['入院日期']},${r['病组代码']},${r['病组']},${r['主诊断代码']},${r['主诊断']},${r['总费用']},${r['住院天数']},${r['出院人次']}`
  ),
];
fs.writeFileSync(path.join(dataDir, 'mr_sample.csv'), mrCsvLines.join('\n'), 'utf-8');
console.log(`生成病案首页: ${mrRecords.length} 条记录`);

// 生成计费明细 JSON
const billingItems = generateBillingItems();
fs.writeFileSync(path.join(dataDir, 'billing_sample.json'), JSON.stringify(billingItems, null, 2), 'utf-8');
console.log(`生成计费明细: ${billingItems.length} 条记录`);

// 生成 HIS 汇总 Excel
const hisSummary = generateHisSummary(mrRecords);
const ws = XLSX.utils.json_to_sheet(hisSummary);
const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, ws, 'HIS汇总');
XLSX.writeFile(wb, path.join(dataDir, 'his_summary_sample.xlsx'));
console.log(`生成HIS汇总: ${hisSummary.length} 条记录`);

// 验证数据一致性
console.log('\n=== 数据一致性验证 ===');
for (const dept of DEPTS) {
  for (const period of [BASE_PERIOD, REPORT_PERIOD]) {
    const mrTotal = mrRecords
      .filter((r: any) => r['科室代码'] === dept.code && r['出院日期'].startsWith(period))
      .reduce((sum: number, r: any) => sum + r['总费用'], 0);
    const billingTotal = billingItems
      .filter((b: any) => b['科室代码'] === dept.code && b['期间'] === period)
      .reduce((sum: number, b: any) => sum + b['金额'], 0);
    const diff = Math.abs(mrTotal - billingTotal);
    console.log(
      `${dept.name} ${period}: MR总费用=${mrTotal}, Billing总费用=${billingTotal}, 差值=${diff} ${diff < 1 ? '✓' : '✗'}`
    );
  }
}

console.log('\n示例数据生成完成!');
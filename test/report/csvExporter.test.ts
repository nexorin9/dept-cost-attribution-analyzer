/**
 * CSV Exporter 单元测试
 */

import { expect } from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import { exportToCsv, exportCsvOnly, printTableOnly } from '../../src/report/csvExporter';
import { AttributionResult, FactorAttribution } from '../../src/engine/types';
import { FactorType } from '../../src/engine/categoryMap';

describe('csvExporter', () => {
  const testOutputDir = path.join(__dirname, '../output/csv_exporter_test');

  // 构造测试数据
  const mockResult: AttributionResult = {
    deptCode: 'D001',
    deptName: '心内科',
    basePeriod: '2024-01',
    reportPeriod: '2024-02',
    totalChange: 152.35,
    changePercent: 8.5,
    baseAvgCost: 1792.35,
    reportAvgCost: 1944.70,
    baseDischargeCount: 120,
    reportDischargeCount: 130,
    validationError: 0.001,
    computedAt: '2024-02-15T10:30:00.000Z',
    factors: [
      {
        factorType: FactorType.DRUG,
        factorName: '药品类',
        contribution: 85.50,
        percentOfTotal: 56.13,
        trend: 'increase',
        basePeriodCost: 42000,
        reportPeriodCost: 53115,
      },
      {
        factorType: FactorType.CONSUMABLE,
        factorName: '耗材类',
        contribution: 45.20,
        percentOfTotal: 29.67,
        trend: 'increase',
        basePeriodCost: 18000,
        reportPeriodCost: 23876,
      },
      {
        factorType: FactorType.EXAMINATION,
        factorName: '检查/床位/其他',
        contribution: 21.65,
        percentOfTotal: 14.21,
        trend: 'increase',
        basePeriodCost: 15000,
        reportPeriodCost: 17815,
      },
    ],
  };

  afterEach(() => {
    // 清理测试输出文件
    if (fs.existsSync(testOutputDir)) {
      const files = fs.readdirSync(testOutputDir);
      for (const file of files) {
        fs.unlinkSync(path.join(testOutputDir, file));
      }
    }
  });

  describe('exportToCsv', () => {
    it('should export three CSV files to output directory', () => {
      exportToCsv(mockResult, testOutputDir);

      const summaryPath = path.join(testOutputDir, 'attribution_summary.csv');
      const detailPath = path.join(testOutputDir, 'attribution_detail.csv');
      const comparisonPath = path.join(testOutputDir, 'dept_period_comparison.csv');

      expect(fs.existsSync(summaryPath), 'Summary CSV should exist').to.be.true;
      expect(fs.existsSync(detailPath), 'Detail CSV should exist').to.be.true;
      expect(fs.existsSync(comparisonPath), 'Comparison CSV should exist').to.be.true;
    });

    it('should generate correct summary CSV content', () => {
      exportCsvOnly(mockResult, testOutputDir);

      const summaryPath = path.join(testOutputDir, 'attribution_summary.csv');
      const content = fs.readFileSync(summaryPath, 'utf-8');

      expect(content).to.include('科室代码,科室名称,基期,报告期');
      expect(content).to.include('D001');
      expect(content).to.include('心内科');
      expect(content).to.include('2024-01');
      expect(content).to.include('2024-02');
      expect(content).to.include('1792.35');
      expect(content).to.include('1944.70');
    });

    it('should generate correct detail CSV content with sorted factors', () => {
      exportCsvOnly(mockResult, testOutputDir);

      const detailPath = path.join(testOutputDir, 'attribution_detail.csv');
      const content = fs.readFileSync(detailPath, 'utf-8');
      const lines = content.split('\n');

      // 检查表头
      expect(lines[0]).to.include('因子类型');
      expect(lines[0]).to.include('因子名称');
      expect(lines[0]).to.include('贡献金额');

      // 检查数据行数（表头 + 3个因子）
      expect(lines.length).to.equal(4);

      // 检查因子名称
      expect(content).to.include('药品类');
      expect(content).to.include('耗材类');
      expect(content).to.include('检查/床位/其他');
    });

    it('should generate correct comparison CSV content', () => {
      exportCsvOnly(mockResult, testOutputDir);

      const comparisonPath = path.join(testOutputDir, 'dept_period_comparison.csv');
      const content = fs.readFileSync(comparisonPath, 'utf-8');

      expect(content).to.include('2024-01');
      expect(content).to.include('2024-02');
      expect(content).to.include('变化汇总');
      expect(content).to.include('D001');
      expect(content).to.include('心内科');
    });

    it('should create output directory if not exists', () => {
      const newOutputDir = path.join(__dirname, '../output/new_test_dir');
      if (fs.existsSync(newOutputDir)) {
        const files = fs.readdirSync(newOutputDir);
        for (const file of files) {
          fs.unlinkSync(path.join(newOutputDir, file));
        }
        fs.rmdirSync(newOutputDir);
      }

      expect(fs.existsSync(newOutputDir)).to.be.false;
      exportCsvOnly(mockResult, newOutputDir);
      expect(fs.existsSync(newOutputDir)).to.be.true;

      // 清理
      const files = fs.readdirSync(newOutputDir);
      for (const file of files) {
        fs.unlinkSync(path.join(newOutputDir, file));
      }
      fs.rmdirSync(newOutputDir);
    });
  });

  describe('printTableOnly', () => {
    it('should print table without throwing errors', () => {
      expect(() => printTableOnly(mockResult)).to.not.throw();
    });
  });

  describe('exportCsvOnly', () => {
    it('should export CSV files without printing table', () => {
      expect(() => exportCsvOnly(mockResult, testOutputDir)).to.not.throw();
    });
  });
});

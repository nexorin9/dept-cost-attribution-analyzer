/**
 * Excel加载器单元测试
 */

import { expect } from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import * as XLSX from 'xlsx';
import {
  loadHisSummary,
  loadHisSummaryBatch,
  loadHisSummaryFromDir,
  getSheetNames,
} from '../../src/data/excelLoader';
import { inferHisSummaryColumnMapping, parsePeriodType } from '../../src/data/hisSummary';

describe('Excel加载器', () => {
  const testDataDir = path.join(__dirname, 'fixtures');

  before(() => {
    // 创建测试用的fixture目录
    if (!fs.existsSync(testDataDir)) {
      fs.mkdirSync(testDataDir, { recursive: true });
    }
  });

  after(() => {
    // 清理测试文件
    if (fs.existsSync(testDataDir)) {
      fs.rmSync(testDataDir, { recursive: true });
    }
  });

  describe('parsePeriodType', () => {
    it('应该正确解析期初类型', () => {
      expect(parsePeriodType('期初')).to.equal('beginning');
      expect(parsePeriodType('beginning')).to.equal('beginning');
      expect(parsePeriodType('begin')).to.equal('beginning');
      expect(parsePeriodType('BEGINNING')).to.equal('beginning');
    });

    it('应该正确解析期末类型', () => {
      expect(parsePeriodType('期末')).to.equal('end');
      expect(parsePeriodType('end')).to.equal('end');
      expect(parsePeriodType('')).to.equal('end');
      expect(parsePeriodType(undefined)).to.equal('end');
    });
  });

  describe('inferHisSummaryColumnMapping', () => {
    it('应该能正确推断标准表头', () => {
      const headers = ['科室代码', '科室', '期间', '类型', '出院人次', '总费用', '均次费用'];
      const mapping = inferHisSummaryColumnMapping(headers);

      expect(mapping['科室代码']).to.equal('deptCode');
      expect(mapping['科室']).to.equal('deptName');
      expect(mapping['期间']).to.equal('period');
      expect(mapping['类型']).to.equal('type');
      expect(mapping['出院人次']).to.equal('dischargeCount');
      expect(mapping['总费用']).to.equal('totalCost');
    });

    it('应该能处理带空格的表头', () => {
      const headers = ['  科室代码  ', '科室', '期间'];
      const mapping = inferHisSummaryColumnMapping(headers);

      expect(mapping['  科室代码  ']).to.equal('deptCode');
    });

    it('应该能处理"科室名称"作为deptName', () => {
      const headers = ['科室代码', '科室名称', '期间'];
      const mapping = inferHisSummaryColumnMapping(headers);

      expect(mapping['科室名称']).to.equal('deptName');
    });
  });

  describe('loadHisSummary', () => {
    it('应该能正确加载标准Excel文件', async () => {
      // 创建测试Excel数据
      const data = [
        ['科室代码', '科室', '期间', '类型', '出院人次', '总费用', '均次费用'],
        ['D001', '心内科', '2024-01', '期末', 50, 750000, 15000],
        ['D001', '心内科', '2024-02', '期末', 55, 880000, 16000],
        ['D002', '消化内科', '2024-01', '期末', 40, 480000, 12000],
      ];

      const worksheet = XLSX.utils.aoa_to_sheet(data);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Sheet1');

      const excelPath = path.join(testDataDir, 'his_test.xlsx');
      XLSX.writeFile(workbook, excelPath);

      const records = await loadHisSummary(excelPath);

      expect(records).to.have.lengthOf(3);
      expect(records[0].deptCode).to.equal('D001');
      expect(records[0].deptName).to.equal('心内科');
      expect(records[0].period).to.equal('2024-01');
      expect(records[0].type).to.equal('end');
      expect(records[0].dischargeCount).to.equal(50);
      expect(records[0].totalCost).to.equal(750000);
      expect(records[0].avgCostPerVisit).to.equal(15000);
    });

    it('应该能正确解析期初类型', async () => {
      const data = [
        ['科室代码', '科室', '期间', '类型', '出院人次', '总费用', '均次费用'],
        ['D001', '心内科', '2024-01', '期初', 48, 720000, 15000],
      ];

      const worksheet = XLSX.utils.aoa_to_sheet(data);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Sheet1');

      const excelPath = path.join(testDataDir, 'his_beginning.xlsx');
      XLSX.writeFile(workbook, excelPath);

      const records = await loadHisSummary(excelPath);

      expect(records).to.have.lengthOf(1);
      expect(records[0].type).to.equal('beginning');
    });

    it('应该能处理费用中的千分位逗号', async () => {
      const data = [
        ['科室代码', '科室', '期间', '类型', '出院人次', '总费用', '均次费用'],
        ['D001', '心内科', '2024-01', '期末', 50, '750,000', 15000],
      ];

      const worksheet = XLSX.utils.aoa_to_sheet(data);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Sheet1');

      const excelPath = path.join(testDataDir, 'his_comma.xlsx');
      XLSX.writeFile(workbook, excelPath);

      const records = await loadHisSummary(excelPath);

      expect(records).to.have.lengthOf(1);
      expect(records[0].totalCost).to.equal(750000);
    });

    it('应该能处理科室代码为数字的情况', async () => {
      const data = [
        ['科室代码', '科室', '期间', '类型', '出院人次', '总费用', '均次费用'],
        [1001, '心内科', '2024-01', '期末', 50, 750000, 15000],
      ];

      const worksheet = XLSX.utils.aoa_to_sheet(data);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Sheet1');

      const excelPath = path.join(testDataDir, 'his_numeric_code.xlsx');
      XLSX.writeFile(workbook, excelPath);

      const records = await loadHisSummary(excelPath);

      expect(records).to.have.lengthOf(1);
      expect(records[0].deptCode).to.equal('1001');
    });

    it('应该跳过空行', async () => {
      const data = [
        ['科室代码', '科室', '期间', '类型', '出院人次', '总费用', '均次费用'],
        ['D001', '心内科', '2024-01', '期末', 50, 750000, 15000],
        [],
        ['D002', '消化内科', '2024-01', '期末', 40, 480000, 12000],
      ];

      const worksheet = XLSX.utils.aoa_to_sheet(data);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Sheet1');

      const excelPath = path.join(testDataDir, 'his_empty_row.xlsx');
      XLSX.writeFile(workbook, excelPath);

      const records = await loadHisSummary(excelPath);

      // 空行应该被跳过
      expect(records).to.have.lengthOf(2);
    });

    it('文件不存在时应该抛出错误', async () => {
      try {
        await loadHisSummary('/nonexistent/file.xlsx');
        expect.fail('应该抛出错误');
      } catch (err: any) {
        expect(err.message).to.include('文件不存在');
      }
    });
  });

  describe('loadHisSummaryBatch', () => {
    it('应该能批量加载多个Excel文件', async () => {
      const data1 = [
        ['科室代码', '科室', '期间', '类型', '出院人次', '总费用', '均次费用'],
        ['D001', '心内科', '2024-01', '期末', 50, 750000, 15000],
      ];

      const data2 = [
        ['科室代码', '科室', '期间', '类型', '出院人次', '总费用', '均次费用'],
        ['D002', '消化内科', '2024-01', '期末', 40, 480000, 12000],
      ];

      const workbook1 = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook1, XLSX.utils.aoa_to_sheet(data1), 'Sheet1');
      const excelPath1 = path.join(testDataDir, 'his_batch1.xlsx');
      XLSX.writeFile(workbook1, excelPath1);

      const workbook2 = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook2, XLSX.utils.aoa_to_sheet(data2), 'Sheet1');
      const excelPath2 = path.join(testDataDir, 'his_batch2.xlsx');
      XLSX.writeFile(workbook2, excelPath2);

      const records = await loadHisSummaryBatch([excelPath1, excelPath2]);

      expect(records).to.have.lengthOf(2);
    });

    it('应该跳过不存在的文件并给出警告', async () => {
      const data = [
        ['科室代码', '科室', '期间', '类型', '出院人次', '总费用', '均次费用'],
        ['D001', '心内科', '2024-01', '期末', 50, 750000, 15000],
      ];

      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(data), 'Sheet1');
      const excelPath = path.join(testDataDir, 'his_batch_valid.xlsx');
      XLSX.writeFile(workbook, excelPath);

      const records = await loadHisSummaryBatch([
        excelPath,
        '/nonexistent/file.xlsx',
      ]);

      // 只有一个有效文件
      expect(records).to.have.lengthOf(1);
    });
  });

  describe('loadHisSummaryFromDir', () => {
    it('应该能从目录自动加载Excel文件', async () => {
      const data = [
        ['科室代码', '科室', '期间', '类型', '出院人次', '总费用', '均次费用'],
        ['D001', '心内科', '2024-01', '期末', 50, 750000, 15000],
        ['D002', '消化内科', '2024-01', '期末', 40, 480000, 12000],
      ];

      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(data), 'Sheet1');
      const excelPath = path.join(testDataDir, 'auto_load.xlsx');
      XLSX.writeFile(workbook, excelPath);

      const records = await loadHisSummaryFromDir(testDataDir);

      expect(records.length).to.be.greaterThan(0);
    });

    it('目录不存在时应该抛出错误', async () => {
      try {
        await loadHisSummaryFromDir('/nonexistent/dir');
        expect.fail('应该抛出错误');
      } catch (err: any) {
        expect(err.message).to.include('目录不存在');
      }
    });

    it('目录中没有Excel文件时应该抛出错误', async () => {
      const emptyDir = path.join(testDataDir, 'empty');
      if (!fs.existsSync(emptyDir)) {
        fs.mkdirSync(emptyDir, { recursive: true });
      }

      try {
        await loadHisSummaryFromDir(emptyDir);
        expect.fail('应该抛出错误');
      } catch (err: any) {
        expect(err.message).to.include('目录中没有Excel文件');
      }
    });
  });

  describe('getSheetNames', () => {
    it('应该能获取工作表名称列表', () => {
      const data = [
        ['科室代码', '科室'],
        ['D001', '心内科'],
      ];

      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(data), '科室汇总');
      XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(data), '明细');

      const excelPath = path.join(testDataDir, 'multi_sheet.xlsx');
      XLSX.writeFile(workbook, excelPath);

      const sheetNames = getSheetNames(excelPath);

      expect(sheetNames).to.include('科室汇总');
      expect(sheetNames).to.include('明细');
    });

    it('文件不存在时应该抛出错误', () => {
      try {
        getSheetNames('/nonexistent/file.xlsx');
        expect.fail('应该抛出错误');
      } catch (err: any) {
        expect(err.message).to.include('文件不存在');
      }
    });
  });
});

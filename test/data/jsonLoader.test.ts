/**
 * JSON加载器单元测试
 */

import { expect } from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import { loadBillingData, loadBillingDataBatch, loadBillingDataFromDir } from '../../src/data/jsonLoader';
import { inferFieldMapping } from '../../src/data/billingItem';

describe('JSON加载器', () => {
  const testDataDir = path.join(__dirname, 'fixtures');

  before(() => {
    // 创建测试用的fixture目录
    if (!fs.existsSync(testDataDir)) {
      fs.mkdirSync(testDataDir, { recursive: true });
    }
  });

  beforeEach(() => {
    // 清理测试目录中的文件
    if (fs.existsSync(testDataDir)) {
      const files = fs.readdirSync(testDataDir);
      for (const file of files) {
        fs.unlinkSync(path.join(testDataDir, file));
      }
    }
  });

  after(() => {
    // 清理测试文件
    if (fs.existsSync(testDataDir)) {
      fs.rmSync(testDataDir, { recursive: true });
    }
  });

  describe('inferFieldMapping', () => {
    it('应该能正确推断标准字段', () => {
      const keys = ['科室代码', '科室', '住院号', '数量', '单价', '金额'];
      const mapping = inferFieldMapping(keys);

      expect(mapping['科室代码']).to.equal('deptCode');
      expect(mapping['科室']).to.equal('deptName');
      expect(mapping['住院号']).to.equal('patientId');
      expect(mapping['数量']).to.equal('quantity');
    });

    it('应该能处理带空格的字段名', () => {
      const keys = ['  科室代码  ', '科室', '住院号'];
      const mapping = inferFieldMapping(keys);

      expect(mapping['  科室代码  ']).to.equal('deptCode');
    });
  });

  describe('loadBillingData', () => {
    it('应该能正确加载标准JSON数组文件', async () => {
      const jsonContent = [
        {
          "科室代码": "D001",
          "科室": "心内科",
          "住院号": "P001",
          "病组代码": "DRG001",
          "费用大类代码": "C01",
          "费用大类": "药品类",
          "项目代码": "I001",
          "项目名称": "阿司匹林",
          "数量": 10,
          "单价": 5.5,
          "金额": 55,
          "计费日期": "2024-01-15",
          "期间": "2024-01"
        },
        {
          "科室代码": "D001",
          "科室": "心内科",
          "住院号": "P001",
          "病组代码": "DRG001",
          "费用大类代码": "C02",
          "费用大类": "耗材类",
          "项目代码": "I002",
          "项目名称": "输液器",
          "数量": 5,
          "单价": 8,
          "金额": 40,
          "计费日期": "2024-01-15",
          "期间": "2024-01"
        }
      ];

      const jsonPath = path.join(testDataDir, 'billing_test.json');
      fs.writeFileSync(jsonPath, JSON.stringify(jsonContent), 'utf8');

      const records = await loadBillingData(jsonPath);

      expect(records).to.have.lengthOf(2);
      expect(records[0].deptCode).to.equal('D001');
      expect(records[0].deptName).to.equal('心内科');
      expect(records[0].categoryName).to.equal('药品类');
      expect(records[0].amount).to.equal(55);
      expect(records[1].categoryName).to.equal('耗材类');
    });

    it('应该能加载包含data字段的JSON对象', async () => {
      const jsonContent = {
        "data": [
          {
            "科室代码": "D001",
            "科室": "心内科",
            "住院号": "P001",
            "费用大类": "药品类",
            "数量": 10,
            "金额": 100
          }
        ]
      };

      const jsonPath = path.join(testDataDir, 'billing_data_field.json');
      fs.writeFileSync(jsonPath, JSON.stringify(jsonContent), 'utf8');

      const records = await loadBillingData(jsonPath);

      expect(records).to.have.lengthOf(1);
      expect(records[0].deptCode).to.equal('D001');
      expect(records[0].amount).to.equal(100);
    });

    it('应该能加载包含items字段的JSON对象', async () => {
      const jsonContent = {
        "items": [
          {
            "科室代码": "D002",
            "科室": "消化内科",
            "住院号": "P002",
            "费用大类": "检查类",
            "数量": 2,
            "金额": 200
          }
        ]
      };

      const jsonPath = path.join(testDataDir, 'billing_items_field.json');
      fs.writeFileSync(jsonPath, JSON.stringify(jsonContent), 'utf8');

      const records = await loadBillingData(jsonPath);

      expect(records).to.have.lengthOf(1);
      expect(records[0].deptName).to.equal('消化内科');
    });

    it('应该能处理驼峰命名的字段', async () => {
      const jsonContent = [
        {
          "deptCode": "D001",
          "deptName": "心内科",
          "patientId": "P001",
          "categoryName": "药品类",
          "quantity": 10,
          "amount": 100
        }
      ];

      const jsonPath = path.join(testDataDir, 'billing_camel.json');
      fs.writeFileSync(jsonPath, JSON.stringify(jsonContent), 'utf8');

      const records = await loadBillingData(jsonPath);

      expect(records).to.have.lengthOf(1);
      expect(records[0].deptCode).to.equal('D001');
      expect(records[0].deptName).to.equal('心内科');
    });

    it('应该能处理费用中的千分位逗号', async () => {
      const jsonContent = [
        {
          "科室代码": "D001",
          "科室": "心内科",
          "住院号": "P001",
          "费用大类": "药品类",
          "数量": "10",
          "单价": "1,000.50",
          "金额": "10,005"
        }
      ];

      const jsonPath = path.join(testDataDir, 'billing_comma.json');
      fs.writeFileSync(jsonPath, JSON.stringify(jsonContent), 'utf8');

      const records = await loadBillingData(jsonPath);

      expect(records).to.have.lengthOf(1);
      expect(records[0].unitPrice).to.equal(1000.5);
      expect(records[0].amount).to.equal(10005);
    });

    it('应该跳过无效记录', async () => {
      const jsonContent = [
        {
          "科室代码": "D001",
          "科室": "心内科",
          "住院号": "P001",
          "费用大类": "药品类",
          "金额": 100
        },
        {
          "科室代码": "",
          "科室": "",
          "住院号": "",
          "费用大类": "",
          "金额": 0
        },
        {
          "科室代码": "D002",
          "科室": "消化内科",
          "住院号": "P002",
          "费用大类": "检查类",
          "金额": 200
        }
      ];

      const jsonPath = path.join(testDataDir, 'billing_invalid.json');
      fs.writeFileSync(jsonPath, JSON.stringify(jsonContent), 'utf8');

      const records = await loadBillingData(jsonPath);

      // 第二条记录缺少关键字段，应该被跳过
      expect(records).to.have.lengthOf(2);
    });

    it('应该处理空数组', async () => {
      const jsonContent: any[] = [];

      const jsonPath = path.join(testDataDir, 'billing_empty.json');
      fs.writeFileSync(jsonPath, JSON.stringify(jsonContent), 'utf8');

      const records = await loadBillingData(jsonPath);

      expect(records).to.have.lengthOf(0);
    });

    it('文件不存在时应该抛出错误', async () => {
      try {
        await loadBillingData('/nonexistent/file.json');
        expect.fail('应该抛出错误');
      } catch (err: any) {
        expect(err.message).to.include('文件不存在');
      }
    });

    it('JSON格式错误时应该抛出解析错误', async () => {
      const jsonPath = path.join(testDataDir, 'billing_invalid_json.json');
      fs.writeFileSync(jsonPath, '{ invalid json }', 'utf8');

      try {
        await loadBillingData(jsonPath);
        expect.fail('应该抛出错误');
      } catch (err: any) {
        expect(err.message).to.include('JSON解析错误');
      }
    });
  });

  describe('loadBillingDataBatch', () => {
    it('应该能批量加载多个JSON文件', async () => {
      const json1 = [
        { "科室代码": "D001", "科室": "心内科", "住院号": "P001", "费用大类": "药品类", "金额": 100 }
      ];
      const json2 = [
        { "科室代码": "D002", "科室": "消化内科", "住院号": "P002", "费用大类": "检查类", "金额": 200 }
      ];

      const jsonPath1 = path.join(testDataDir, 'billing_batch1.json');
      const jsonPath2 = path.join(testDataDir, 'billing_batch2.json');
      fs.writeFileSync(jsonPath1, JSON.stringify(json1), 'utf8');
      fs.writeFileSync(jsonPath2, JSON.stringify(json2), 'utf8');

      const records = await loadBillingDataBatch([jsonPath1, jsonPath2]);

      expect(records).to.have.lengthOf(2);
    });

    it('应该跳过不存在的文件并给出警告', async () => {
      // 创建测试文件
      const jsonContent = [
        { "科室代码": "D003", "科室": "呼吸内科", "住院号": "P003", "费用大类": "操作类", "金额": 300 }
      ];
      const jsonPath = path.join(testDataDir, 'billing_skip_test.json');
      fs.writeFileSync(jsonPath, JSON.stringify(jsonContent), 'utf8');

      const records = await loadBillingDataBatch([
        jsonPath,
        '/nonexistent/file.json',
      ]);

      // 只有一个有效文件
      expect(records).to.have.lengthOf(1);
    });
  });

  describe('loadBillingDataFromDir', () => {
    it('应该能从目录自动加载JSON文件', async () => {
      const jsonContent = [
        { "科室代码": "D001", "科室": "心内科", "住院号": "P001", "费用大类": "药品类", "金额": 100 },
        { "科室代码": "D002", "科室": "消化内科", "住院号": "P002", "费用大类": "检查类", "金额": 200 }
      ];

      const jsonPath = path.join(testDataDir, 'auto_load.json');
      fs.writeFileSync(jsonPath, JSON.stringify(jsonContent), 'utf8');

      const records = await loadBillingDataFromDir(testDataDir);

      expect(records.length).to.be.greaterThan(0);
    });

    it('目录不存在时应该抛出错误', async () => {
      try {
        await loadBillingDataFromDir('/nonexistent/dir');
        expect.fail('应该抛出错误');
      } catch (err: any) {
        expect(err.message).to.include('目录不存在');
      }
    });
  });
});

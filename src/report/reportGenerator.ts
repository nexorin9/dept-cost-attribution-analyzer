/**
 * HTML报告生成器
 * 生成包含摘要卡片、瀑布图、因子明细表格的完整HTML报告
 */

import { AttributionResult, ReportConfig, FactorAttribution } from '../engine/types';
import { WaterfallRenderer } from '../visualizer/waterfallRenderer';
import * as path from 'path';

const DEFAULT_TEMPLATE_PATH = path.join(__dirname, '../../templates/waterfall_template.html');

/**
 * 生成完整的HTML报告
 */
export function generateHtmlReport(
  dept: string,
  period: string,
  result: AttributionResult,
  config: ReportConfig = {}
): string {
  const {
    title = `科室月均次费用归因分析报告 - ${dept}`,
    includeChart = true,
    includeDetailTable = true,
    tableSortField = 'percentOfTotal',
    tableSortDirection = 'desc'
  } = config;

  // 使用 WaterfallRenderer 生成瀑布图（嵌入模式）
  const waterfallRenderer = new WaterfallRenderer(DEFAULT_TEMPLATE_PATH);
  const chartHtml = includeChart ? waterfallRenderer.renderWaterfallChartEmbedded(result) : '';

  // 生成摘要卡片
  const summaryCards = generateSummaryCards(result);

  // 生成因子明细表格
  const detailTable = includeDetailTable
    ? generateDetailTable(result.factors, tableSortField, tableSortDirection)
    : '';

  // 组装完整HTML
  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(title)}</title>
  <link rel="stylesheet" href="styles.css">
  <script src="https://cdn.jsdelivr.net/npm/echarts@5.4.3/dist/echarts.min.js"></script>
</head>
<body>
  <div class="report-container">
    <div class="report-header">
      <div class="report-title">${escapeHtml(title)}</div>
      <div class="report-meta">
        <span>科室：${escapeHtml(result.deptName)}（${escapeHtml(result.deptCode)}）</span> |
        <span>基期：${escapeHtml(result.basePeriod)}</span> |
        <span>报告期：${escapeHtml(result.reportPeriod)}</span> |
        <span>生成时间：${new Date().toLocaleString('zh-CN')}</span>
      </div>
    </div>
    <div class="report-body">
      ${summaryCards}
      ${generateTopFactors(result)}
      ${chartHtml ? `<div class="chart-section"><div class="section-title">费用归因瀑布图</div><div class="chart-container">${chartHtml}</div></div>` : ''}
      ${detailTable}
      <div class="validation-info">
        归因验证误差：${Math.abs(result.validationError).toFixed(4)} 元
        ${Math.abs(result.validationError) < 0.01 ? '✓ 验证通过' : '✗ 误差超出容差'}
      </div>
    </div>
  </div>
  <script>
    // 表格排序功能
    document.querySelectorAll('.detail-table th[data-sort]').forEach(function(th) {
      th.addEventListener('click', function() {
        const field = th.getAttribute('data-sort');
        const currentDir = th.getAttribute('data-dir') || 'desc';
        const newDir = currentDir === 'asc' ? 'desc' : 'asc';
        th.setAttribute('data-dir', newDir);
        sortTable(field, newDir);
      });
    });

    function sortTable(field, direction) {
      const tbody = document.querySelector('.detail-table tbody');
      const rows = Array.from(tbody.querySelectorAll('tr'));
      const ths = document.querySelectorAll('.detail-table th[data-sort]');
      ths.forEach(function(h) { h.classList.remove('sort-active'); });
      document.querySelector('.detail-table th[data-sort="' + field + '"]').classList.add('sort-active');

      rows.sort(function(a, b) {
        let aVal, bVal;
        const aTd = a.querySelector('[data-' + field + ']');
        const bTd = b.querySelector('[data-' + field + ']');
        if (field === 'trend') {
          aVal = aTd.textContent.trim();
          bVal = bTd.textContent.trim();
          return direction === 'asc' ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
        } else {
          aVal = parseFloat(aTd.getAttribute('data-value') || aTd.textContent.replace(/[^0-9.-]/g, ''));
          bVal = parseFloat(bTd.getAttribute('data-value') || bTd.textContent.replace(/[^0-9.-]/g, ''));
        }
        return direction === 'asc' ? aVal - bVal : bVal - aVal;
      });
      rows.forEach(function(row) { tbody.appendChild(row); });
    }
  </script>
</body>
</html>`;

  return html;
}

/**
 * 生成摘要卡片HTML
 */
function generateSummaryCards(result: AttributionResult): string {
  const changeClass = result.totalChange >= 0 ? 'positive' : 'negative';
  const changeSign = result.totalChange >= 0 ? '+' : '';

  const cards = [
    {
      label: '总变化金额',
      value: `${changeSign}${result.totalChange.toFixed(2)} 元`,
      valueClass: changeClass,
      sub: `均次费用变化`
    },
    {
      label: '变化率',
      value: `${changeSign}${result.changePercent.toFixed(2)}%`,
      valueClass: changeClass,
      sub: `(${result.baseAvgCost.toFixed(2)} → ${result.reportAvgCost.toFixed(2)})`
    },
    {
      label: '基期均次费用',
      value: `${result.baseAvgCost.toFixed(2)} 元`,
      valueClass: '',
      sub: `出院 ${result.baseDischargeCount} 人次`
    },
    {
      label: '报告期均次费用',
      value: `${result.reportAvgCost.toFixed(2)} 元`,
      valueClass: '',
      sub: `出院 ${result.reportDischargeCount} 人次`
    }
  ];

  return `
    <div class="summary-section">
      <div class="summary-cards">
        ${cards.map(card => `
          <div class="summary-card">
            <div class="summary-card-label">${card.label}</div>
            <div class="summary-card-value ${card.valueClass}">${card.value}</div>
            <div class="summary-card-sub">${card.sub}</div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

/**
 * 生成主要驱动因子TOP3
 */
function generateTopFactors(result: AttributionResult): string {
  // 按贡献绝对值排序
  const sorted = [...result.factors]
    .map(f => ({ ...f, absContribution: Math.abs(f.contribution) }))
    .sort((a, b) => b.absContribution - a.absContribution)
    .slice(0, 3);

  return `
    <div class="top-factors">
      <div class="top-factors-title">主要驱动因子 TOP 3</div>
      ${sorted.map((factor, index) => {
        const sign = factor.contribution >= 0 ? '+' : '';
        const valueClass = factor.contribution >= 0 ? 'positive' : 'negative';
        return `
          <div class="top-factor-item">
            <span class="top-factor-name">${index + 1}. ${escapeHtml(factor.factorName)}</span>
            <span class="top-factor-contribution ${valueClass}">${sign}${factor.contribution.toFixed(2)} 元（${sign}${factor.percentOfTotal.toFixed(1)}%）</span>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

/**
 * 生成因子明细表格HTML
 */
function generateDetailTable(
  factors: FactorAttribution[],
  sortField: keyof FactorAttribution = 'percentOfTotal',
  sortDirection: 'asc' | 'desc' = 'desc'
): string {
  const headers = [
    { key: 'factorName', label: '因子名称' },
    { key: 'contribution', label: '贡献金额（元）' },
    { key: 'percentOfTotal', label: '占总变化（%）' },
    { key: 'trend', label: '趋势' },
    { key: 'basePeriodCost', label: '基期费用（元）' },
    { key: 'reportPeriodCost', label: '报告期费用（元）' }
  ];

  // 排序
  const sorted = [...factors].sort((a, b) => {
    let aVal: number | string = a[sortField];
    let bVal: number | string = b[sortField];
    if (sortField === 'contribution' || sortField === 'percentOfTotal' ||
        sortField === 'basePeriodCost' || sortField === 'reportPeriodCost') {
      aVal = Number(aVal);
      bVal = Number(bVal);
    }
    if (sortDirection === 'asc') {
      return aVal < bVal ? -1 : aVal > bVal ? 1 : 0;
    } else {
      return aVal > bVal ? -1 : aVal < bVal ? 1 : 0;
    }
  });

  return `
    <div class="table-section">
      <div class="section-title">因子明细表</div>
      <table class="detail-table">
        <thead>
          <tr>
            ${headers.map(h => `
              <th data-sort="${h.key}" data-dir="${sortField === h.key ? sortDirection : 'desc'}">${h.label}</th>
            `).join('')}
          </tr>
        </thead>
        <tbody>
          ${sorted.map(factor => {
            const trendClass = factor.trend === 'increase' ? 'increase' : 'decrease';
            const trendText = factor.trend === 'increase' ? '↑ 上升' : '↓ 下降';
            const sign = factor.contribution >= 0 ? '+' : '';
            return `
              <tr>
                <td data-factorName>${escapeHtml(factor.factorName)}</td>
                <td data-contribution data-value="${factor.contribution}">${sign}${factor.contribution.toFixed(2)}</td>
                <td data-percentOfTotal data-value="${factor.percentOfTotal}">${sign}${factor.percentOfTotal.toFixed(2)}%</td>
                <td data-trend><span class="trend-badge ${trendClass}">${trendText}</span></td>
                <td data-basePeriodCost data-value="${factor.basePeriodCost}">${factor.basePeriodCost.toFixed(2)}</td>
                <td data-reportPeriodCost data-value="${factor.reportPeriodCost}">${factor.reportPeriodCost.toFixed(2)}</td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    </div>
  `;
}

/**
 * HTML特殊字符转义
 */
function escapeHtml(text: string): string {
  const map: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  };
  return text.replace(/[&<>"']/g, char => map[char]);
}

/**
 * HTML报告生成器类（面向对象接口）
 */
export class HtmlReportGenerator {
  private config: ReportConfig;

  constructor(config: ReportConfig = {}) {
    this.config = config;
  }

  generate(dept: string, period: string, result: AttributionResult): string {
    return generateHtmlReport(dept, period, result, this.config);
  }

  setConfig(config: Partial<ReportConfig>): void {
    this.config = { ...this.config, ...config };
  }
}
# Daily Ledger Tools · 日常账本工具

Zero-dependency, mobile-first Chinese personal finance and daily calculation toolkit. Pure HTML, CSS, and JavaScript — no backend, no trackers, works offline.

零依赖、移动端优先的中文个人财务与日常计算工具集。纯前端静态页面，无后端、无追踪，可离线使用。

**Live demo / 在线演示:** [https://xiangzongao0922.github.io/daily-ledger-tools/](https://xiangzongao0922.github.io/daily-ledger-tools/)

**Repository / 仓库:** [https://github.com/xiangzongao0922/daily-ledger-tools](https://github.com/xiangzongao0922/daily-ledger-tools)


## Screenshots / 界面截图

<table>
  <tr>
    <td align="center" width="50%">
      <img src="docs/screenshots/home.png" alt="工具集首页，三张工具卡片" width="420" /><br />
      首页 · Home
    </td>
    <td align="center" width="50%">
      <img src="docs/screenshots/railway-fee-calc.png" alt="12306 火车票退改签计算器结果" width="280" /><br />
      12306 退改签计算器 · Refund &amp; change fees
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/screenshots/bonus-tax-calc.png" alt="年终奖个税对比器结果" width="280" /><br />
      年终奖个税对比器 · Bonus tax comparison
    </td>
    <td align="center" width="50%">
      <img src="docs/screenshots/annual-ledger-2026.png" alt="2026年度账单存档器示例结果" width="280" /><br />
      2026年度账单存档器 · Annual ledger archive
    </td>
  </tr>
</table>

## Tools / 工具

### 1. 12306 Train Ticket Refund & Change Fee Calculator · 火车票退改签计算器

Estimates China Railway refund fees, change fees, and common “change then refund” cases.

按公开规则估算退票手续费、改签手续费，以及改签后再退票的常见情形。

- **Regulatory basis / 依据:** China Railway 《铁路客运价格规则》 Articles 43 and 44, effective 28 December 2026  
  国铁集团《铁路客运价格规则》第 43、44 条，2026 年 12 月 28 日起施行
- Page: [`railway-fee-calc/`](./railway-fee-calc/)

### 2. China Year-End Bonus Tax Optimizer · 年终奖计税对比器

Compares separate taxation of a year-end bonus with combining it into comprehensive income, and flags known separate-tax blind zones.

对比全年一次性奖金单独计税与并入综合所得计税，并提示单独计税盲区。

- **Regulatory basis / 依据:** MOF / STA Announcement No. 30 of 2023. Separate taxation remains available through 31 December 2027.  
  财政部 税务总局公告 2023 年第 30 号。单独计税政策适用至 2027 年 12 月 31 日。
- Page: [`bonus-tax-calc/`](./bonus-tax-calc/)

### 3. 2026 Annual Ledger Archive · 2026年度账单存档器

Enter 2026 after-tax income and four spending categories (housing, food, commute, shopping/entertainment), by year or by month. It calculates the annual savings rate, net savings, average daily spending, and spending breakdown, assigns a yearly ledger persona, and draws a shareable archive card locally in the browser.

填入 2026 年税后收入和住房、餐饮、通勤、购物娱乐四项开销（支持按年或按月填写），算出年度储蓄率、净攒下金额、日均花销和支出结构，给出年度账单人设，并在浏览器本地生成可保存的存档卡。

- **Calculation / 计算口径:** Savings rate = net savings / after-tax income. Switching between yearly and monthly entry converts amounts by 12 months. The share card is drawn locally with Canvas.  
  储蓄率 = 净结余 / 税后总收入。按年 / 按月切换时，金额自动按 12 个月折算。分享卡片由浏览器本地 Canvas 生成。
- Page: [`annual-ledger-2026/`](./annual-ledger-2026/)
- Live / 在线体验: [https://xiangzongao0922.github.io/daily-ledger-tools/annual-ledger-2026/](https://xiangzongao0922.github.io/daily-ledger-tools/annual-ledger-2026/)

Results are for reference only. Actual charges follow 12306, the station, or the withholding filing.

计算结果仅供参考，实际以铁路 12306、车站或扣缴申报为准。

## Architecture / 架构

- 100% client-side; nothing is uploaded
- Zero dependencies: no frameworks, no CDN, no analytics
- Instant calculation in the browser
- Privacy-first and usable offline after the files are saved
- Static files at the repository root, ready for GitHub Pages

## Local usage / 本地使用

```bash
git clone https://github.com/xiangzongao0922/daily-ledger-tools.git
cd daily-ledger-tools
```

Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8080
```

Then visit `http://localhost:8080/`.

Optional browser checks (not required to use the site):

```bash
node tests/verify.mjs
```

## License / 许可

[MIT](./LICENSE) © 2026 Xiang

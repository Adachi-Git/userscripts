# U2 Torrent Filter

[English](README.md) | 简体中文

给 **U2**（[u2.dmhy.org](https://u2.dmhy.org)）的种子列表、候选列表加一层**按发布人 + 关键词过滤**的 Tampermonkey 用户脚本。

U2 的列表页（`torrents.php`、`offers.php`）不显示发布人，要看是谁发的只能一条条点进详情页。这个脚本把当前页每个种子的发布人抓下来、存进浏览器的 IndexedDB，然后在列表顶部加一排控件：选发布人、填关键词、挑一种模式，不需要的行就隐藏掉。

## 功能

- **发布人解析** —— 自动抓当前页每个种子的详情页（每批 25 个并发），从信息表里解析出发布人。
- **本地缓存** —— 发布人按详情页 URL 存进 IndexedDB，第二次访问不再发请求。
- **发布人下拉框** —— `ALL` 加上本页所有发布人，按字母序排列。
- **关键词输入** —— 逗号分隔，半角 `,` 和全角 `，` 都认；大小写不敏感的子串匹配。
- **AND / OR 开关** —— 决定多个关键词是"全都要命中"还是"命中任意一个"。
- **八种过滤模式** —— 见下表。
- **记住上次状态** —— 发布人、关键词、模式、逻辑关系都会保存，下次打开页面自动套用。

## 安装

1. 安装 [Tampermonkey](https://www.tampermonkey.net/)（或其他兼容的用户脚本管理器）。
2. 打开安装链接并确认：

   ```
   https://cdn.jsdelivr.net/gh/Adachi-Git/U2TorrentFilter/U2TorrentFilter.user.js
   ```

3. 登录 U2，打开 [torrents.php](https://u2.dmhy.org/torrents.php) 或 [offers.php](https://u2.dmhy.org/offers.php)。

过滤栏挂在种子名称列的表头上，从左到右是：模式选择、发布人下拉框、关键词输入框、**Filter** 按钮、AND 复选框。

> 脚本用的是你的登录态：抓发布人时是带着浏览器 Cookie 去请求详情页的。

## 过滤模式

模式名读作「发布人动作,关键词动作」：`Include` 保留命中行，`Exclude` 隐藏命中行，`Ignored` 表示这一维不参与过滤。

| 编号 | 名称 | 选中发布人时 | 关键词 |
| --- | --- | --- | --- |
| 1 | `Include,Include` | 只保留该发布人的种子 | 必须命中 |
| 7 | `Include,Exclude` | 只保留该发布人的种子 | 必须**不**命中 |
| 2 | `Exclude,Exclude` | 排除该发布人的种子 | 同时排除命中关键词的 |
| 8 | `Exclude,Include` | 排除该发布人的种子 | 剩下的只保留命中关键词的 |
| 3 | `Include,Ignored` | 只保留该发布人 | 忽略 |
| 4 | `Exclude,Ignored` | 只排除该发布人 | 忽略 |
| 5 | `Exclude then Exclude` | 排除该发布人 | 先排除命中关键词的 |
| 6 | `Exclude then Include` | 保留该发布人 | 只保留命中关键词的 |

发布人选 `ALL` 时，模式里的发布人部分等于不生效，只剩关键词部分（所以模式 3、4 选 `ALL` 就是全显示 / 全隐藏）。

## 数据导入导出

发布人缓存按浏览器存储，换机器就没了。配套脚本用来搬缓存，也能省掉首次抓取的开销：

```
https://cdn.jsdelivr.net/gh/Adachi-Git/U2TorrentFilter/ImportExportData.user.js
```

它在页面左上角加一个文件选择框和一个 **Export Data** 按钮，读写的就是同一个 IndexedDB。

仓库里还附带一份预先抓好的缓存：

```
https://cdn.jsdelivr.net/gh/Adachi-Git/U2TorrentFilter/U2indexedDB_data.json
```

共 **40,449** 条，格式是 `https://u2.dmhy.org/details.php?id=<id>&hit=1` → 发布人名，外加一条 `filterSettings`。导入一次后，列表里绝大多数种子不用再请求就能直接过滤。

## 实现方式

- `@match` 只覆盖 `torrents.php` 和 `offers.php`。
- 用 [localforage](https://github.com/localForage/localForage) 1.10（cdnjs 加载）包了一层 IndexedDB。
- 页面上的每个 `a.tooltip` 当作种子详情链接，按 25 个一批用 `Promise.all` 并发抓取。
- 发布人从信息表里读：找文本为 `发布人 / 發佈人 / 發布人 / Uploader / Загрузил` 的 `td.rowhead`，取它的下一个单元格，再套这些选择器：

  ```
  a[class$="_Name"] bdo, span.torrentsign b, a.faqlink, .torrentsign,
  .AssistantModerator_Name, i
  ```

- 过滤只改行元素的行内 `display`，不向服务器提交任何东西。
- `filterSettings`（发布人 / 关键词 / 模式 / 逻辑）存在同一个库里，页面加载时读出来重新套用。

## 已知限制

- **强依赖 DOM。** U2 一旦改版，选择器就会失效。
- **首次很慢。** 每个种子一次详情页请求，缓存的意义就是让第二次变快。
- **站点侧压力。** 批量抓详情页会计入你的会话，别一页抓几百条，也别连续刷新。
- **存储不跨浏览器。** IndexedDB 不会同步，换设备请用导入导出脚本。
- 与 U2 官方无关，使用风险自负。

## 许可证

MIT
